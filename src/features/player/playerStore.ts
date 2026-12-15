import { create } from 'zustand';
import { db, nowIso } from '../../core/store/db';
import type { Sentence } from '../../core/doc/model';
import { speak, stopSpeaking } from '../../core/audio/speech';
import { chapterNarration, isBookReady, markAt, narrationBlob, prepareBook, type ChapterNarration } from '../../core/audio/narration';
import { recordEncounter } from '../../core/memory/encounters';
import { logActivity } from '../../core/memory/activity';
import { saveSentence } from '../../core/memory/items';
import { normaliseForSpeech } from '../../core/lang/normalise';
import { lexiconFor } from '../../core/lang/lexicon';
import { isVoiceInstalled, onChapterRendered, useRenderQueue } from '../../core/voice/deviceVoice';
import { useSettings } from '../../app/settings';

/**
 * Listening state, with two engines:
 * - file: a prepared chapter file plays in an audio element, so it carries on with the screen
 *   locked and moves to the next chapter by itself;
 * - voice: the system voice speaks sentence by sentence ("instant mode"), only while the app is open.
 */
export type Engine = 'file' | 'voice';
export type Readiness = 'none' | 'preparing' | 'ready';

interface PlayerState {
  bookId?: string;
  chapter: number;
  sentences: Sentence[];
  index: number;
  playing: boolean;
  rate: number;
  engine: Engine;
  /** Whether the whole book is on the device for locked, offline listening. */
  ready: Readiness;
  /** Where the chapter's file came from: shipped with Leggo or made on this phone. */
  source?: 'studio' | 'device';
  /** Whether Paola is on this phone, to make files for books without prepared narration. */
  deviceVoice: boolean;
  error?: string;
  open: (bookId: string, chapter: number, startSentenceId?: string) => Promise<void>;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  /** Cosa?: replay the last sentence slower, then continue. */
  cosa: () => void;
  /** Segna: save the current sentence for review. */
  segna: () => Promise<void>;
  setRate: (r: number) => void;
  jumpTo: (sentenceId: string) => void;
  stop: () => void;
}

let token = 0;
let audio: HTMLAudioElement | null = null;
let narration: ChapterNarration | undefined;
let objectUrl: string | null = null;
/** While Cosa? replays a sentence slowly in a file, the time at which normal speed comes back. */
let slowUntilMs: number | null = null;

async function savePosition(bookId: string, sentenceId: string) {
  await db.positions.put({ bookId, mode: 'listen', sentenceId, at: nowIso() });
}

async function loadSentences(bookId: string, chapter: number): Promise<Sentence[]> {
  const sentences = await db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).sortBy('id');
  return sentences.sort((a, b) => a.block - b.block || a.idx - b.idx);
}

export const usePlayer = create<PlayerState>((set, get) => {
  const startOf = (i: number) => (narration?.marks[i]?.[1] ?? 0) / 1000;

  const onSentence = (i: number) => {
    const { index, bookId, sentences } = get();
    if (i === index || !bookId) return;
    const left = sentences[index];
    if (left && i > index) void recordEncounter({ sentenceId: left.id, bookId, kind: 'seen', mode: 'listen' });
    set({ index: i });
    const s = sentences[i];
    if (s) void savePosition(bookId, s.id);
  };

  const element = (): HTMLAudioElement => {
    if (audio) return audio;
    const a = new Audio();
    a.preload = 'auto';
    a.addEventListener('timeupdate', () => {
      if (!narration || get().engine !== 'file') return;
      const ms = a.currentTime * 1000;
      if (slowUntilMs !== null && ms >= slowUntilMs) {
        slowUntilMs = null;
        a.playbackRate = get().rate;
      }
      onSentence(markAt(narration.marks, ms));
      if ('mediaSession' in navigator && Number.isFinite(a.duration)) {
        try {
          navigator.mediaSession.setPositionState({ duration: a.duration, position: Math.min(a.currentTime, a.duration), playbackRate: a.playbackRate });
        } catch {
          // Some browsers reject a position while the file is still loading.
        }
      }
    });
    a.addEventListener('play', () => set({ playing: true }));
    a.addEventListener('pause', () => {
      if (!a.ended) set({ playing: false });
    });
    a.addEventListener('ended', () => void nextChapter());
    a.addEventListener('error', () => {
      if (get().engine === 'file' && a.src) set({ playing: false, error: 'audio' });
    });
    if ('mediaSession' in navigator) {
      // Lock-screen and headphone controls: previous = Cosa?, next = Segna.
      const ms = navigator.mediaSession;
      ms.setActionHandler('play', () => get().play());
      ms.setActionHandler('pause', () => get().pause());
      ms.setActionHandler('previoustrack', () => get().cosa());
      ms.setActionHandler('nexttrack', () => void get().segna());
    }
    audio = a;
    return a;
  };

  const describe = async (bookId: string, chapter: number) => {
    if (!('mediaSession' in navigator)) return;
    const [book, ch] = await Promise.all([db.books.get(bookId), db.chapters.get([bookId, chapter])]);
    if (book) navigator.mediaSession.metadata = new MediaMetadata({ title: ch?.title ?? book.title, artist: book.author || 'Leggo', album: book.title });
  };

  /** Loads a chapter's file into the audio element and waits until it can be seeked. */
  const loadFile = async (n: ChapterNarration, startAt: number) => {
    const a = element();
    const blob = await narrationBlob(n);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    a.src = objectUrl;
    a.playbackRate = get().rate;
    await new Promise<void>((resolve) => {
      if (a.readyState >= 1) return resolve();
      a.addEventListener('loadedmetadata', () => resolve(), { once: true });
      a.addEventListener('error', () => resolve(), { once: true });
    });
    a.currentTime = startAt;
  };

  const nextChapter = async () => {
    const { bookId, chapter, sentences, index } = get();
    if (!bookId) return;
    const last = sentences[index];
    if (last) void recordEncounter({ sentenceId: last.id, bookId, kind: 'seen', mode: 'listen' });
    const following = await db.chapters.get([bookId, chapter + 1]);
    if (!following) {
      set({ playing: false });
      return;
    }
    await get().open(bookId, chapter + 1);
    get().play();
  };

  const runFrom = async (index: number, rateOverride?: number) => {
    const my = ++token;
    const { sentences, bookId } = get();
    const s = sentences[index];
    if (!s || !bookId) {
      set({ playing: false });
      return;
    }
    set({ index, playing: true, error: undefined });
    void savePosition(bookId, s.id);
    try {
      const text = normaliseForSpeech(s.text, await lexiconFor(bookId));
      if (my !== token) return;
      await speak(text, { rate: rateOverride ?? get().rate });
    } catch {
      if (my === token) set({ playing: false, error: 'noVoice' });
      return;
    }
    if (my !== token || !get().playing) return;
    void recordEncounter({ sentenceId: s.id, bookId, kind: 'seen', mode: 'listen' });
    if (index + 1 < get().sentences.length) {
      await new Promise((r) => setTimeout(r, 380));
      if (my === token && get().playing) void runFrom(index + 1);
    } else {
      set({ playing: false });
    }
  };

  const seek = (i: number, play: boolean) => {
    const a = element();
    slowUntilMs = null;
    a.playbackRate = get().rate;
    a.currentTime = startOf(i);
    onSentence(i);
    if (play) void a.play().catch(() => set({ playing: false }));
  };

  return {
    chapter: 0,
    sentences: [],
    index: 0,
    playing: false,
    rate: 1,
    engine: 'voice',
    ready: 'none',
    deviceVoice: false,
    open: async (bookId, chapter, startSentenceId) => {
      token++;
      stopSpeaking();
      audio?.pause();
      slowUntilMs = null;
      const sameBook = get().bookId === bookId;
      const sentences = await loadSentences(bookId, chapter);
      const i = startSentenceId ? Math.max(0, sentences.findIndex((s) => s.id === startSentenceId)) : 0;
      const n = await chapterNarration(bookId, chapter);
      // Use the file only when its timing map matches the chapter on this device.
      const usable = n && n.marks.length === sentences.length && n.marks.every((m, k) => m[0] === sentences[k]!.id) ? n : undefined;
      narration = usable;
      set({ bookId, chapter, sentences, index: i, playing: false, error: undefined, engine: usable ? 'file' : 'voice', source: usable?.source });
      void describe(bookId, chapter);
      const deviceVoice = await isVoiceInstalled();
      set({ deviceVoice });
      // Books without prepared narration: Paola makes this chapter and the next two on the phone.
      if (deviceVoice && n?.source !== 'studio' && useSettings.getState().ownVoice === 'device') {
        const count = await db.chapters.where('bookId').equals(bookId).count();
        const wanted = [chapter, chapter + 1, chapter + 2].filter((c) => c < count);
        useRenderQueue.getState().enqueue(bookId, usable ? wanted.slice(1) : wanted, true);
      }
      if (!usable) {
        set({ ready: 'none' });
        return;
      }
      try {
        await loadFile(usable, startOf(i));
      } catch {
        narration = undefined;
        set({ engine: 'voice', ready: 'none' });
        return;
      }
      if (usable.source === 'device') {
        set({ ready: 'ready' });
        return;
      }
      if (sameBook && get().ready === 'ready') return;
      const ready = await isBookReady(bookId);
      set({ ready: ready ? 'ready' : 'preparing' });
      if (!ready) void prepareBook(bookId).then((ok) => get().bookId === bookId && set({ ready: ok ? 'ready' : 'none' }));
    },
    play: () => {
      if (get().engine === 'file') {
        set({ error: undefined });
        void element()
          .play()
          .catch(() => set({ playing: false }));
        return;
      }
      void runFrom(get().index);
    },
    pause: () => {
      token++;
      stopSpeaking();
      audio?.pause();
      set({ playing: false });
    },
    toggle: () => (get().playing ? get().pause() : get().play()),
    next: () => {
      const i = Math.min(get().index + 1, get().sentences.length - 1);
      if (get().engine === 'file') return seek(i, get().playing);
      if (get().playing) void runFrom(i);
      else set({ index: i });
    },
    prev: () => {
      const i = Math.max(get().index - 1, 0);
      if (get().engine === 'file') return seek(i, get().playing);
      if (get().playing) void runFrom(i);
      else set({ index: i });
    },
    cosa: () => {
      const { index, bookId, sentences, engine } = get();
      let target = index;
      // Just after a sentence starts, "what?" means the one before it.
      if (engine === 'file' && audio && index > 0 && audio.currentTime - startOf(index) < 0.8) target = index - 1;
      const s = sentences[target];
      if (bookId && s) void recordEncounter({ sentenceId: s.id, bookId, kind: 'slowReplay', mode: 'listen' });
      const slow = Math.max(0.6, get().rate * 0.8);
      if (engine === 'file' && narration) {
        seek(target, false);
        const a = element();
        a.playbackRate = slow;
        slowUntilMs = narration.marks[target]?.[2] ?? null;
        void a.play().catch(() => set({ playing: false }));
        return;
      }
      void runFrom(target, slow);
    },
    segna: async () => {
      const { sentences, index, bookId } = get();
      const s = sentences[index];
      if (!s || !bookId) return;
      await saveSentence(s, 'segna');
      void recordEncounter({ sentenceId: s.id, bookId, kind: 'mark', mode: 'listen' });
    },
    setRate: (r) => {
      set({ rate: r });
      if (audio && slowUntilMs === null) audio.playbackRate = r;
    },
    jumpTo: (sentenceId) => {
      const i = get().sentences.findIndex((s) => s.id === sentenceId);
      if (i < 0) return;
      if (get().engine === 'file') return seek(i, get().playing);
      if (get().playing) void runFrom(i);
      else set({ index: i });
    },
    stop: () => {
      token++;
      stopSpeaking();
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
      narration = undefined;
      set({ bookId: undefined, sentences: [], index: 0, playing: false, engine: 'voice', ready: 'none', source: undefined });
    }
  };
});

// When Paola finishes the chapter on screen and nothing is playing, switch to her file.
onChapterRendered((bookId, chapter) => {
  const p = usePlayer.getState();
  if (p.bookId !== bookId || p.chapter !== chapter || p.engine === 'file' || p.playing) return;
  void p.open(bookId, chapter, p.sentences[p.index]?.id);
});

// Listening time (F-TD-02): counted only while audio plays, written every 15 seconds and on pause.
{
  let since: number | null = null;
  let book: string | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const flush = () => {
    if (since === null || !book) return;
    const secs = Math.round((Date.now() - since) / 1000);
    since = Date.now();
    if (secs > 0) void logActivity(book, 'listen', Math.min(secs, 60));
  };
  usePlayer.subscribe((s) => {
    const on = s.playing && Boolean(s.bookId);
    if (on && since === null) {
      since = Date.now();
      book = s.bookId;
      timer = setInterval(flush, 15_000);
    } else if (!on && since !== null) {
      flush();
      since = null;
      clearInterval(timer);
    } else if (on && s.bookId !== book) {
      flush();
      book = s.bookId;
    }
  });
}
