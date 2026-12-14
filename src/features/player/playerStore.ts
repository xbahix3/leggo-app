import { create } from 'zustand';
import { db, nowIso } from '../../core/store/db';
import type { Sentence } from '../../core/doc/model';
import { speak, stopSpeaking } from '../../core/audio/speech';
import { recordEncounter } from '../../core/memory/encounters';
import { saveSentence } from '../../core/memory/items';

/**
 * Listening state. In this version sentences are spoken one at a time by the system voice
 * ("instant mode"). Prepared chapter files for locked listening plug in as a second engine (M3/M4).
 */
interface PlayerState {
  bookId?: string;
  chapter: number;
  sentences: Sentence[];
  index: number;
  playing: boolean;
  rate: number;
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

async function savePosition(bookId: string, sentenceId: string) {
  await db.positions.put({ bookId, mode: 'listen', sentenceId, at: nowIso() });
}

export const usePlayer = create<PlayerState>((set, get) => {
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
      await speak(s.text, { rate: rateOverride ?? get().rate });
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

  return {
    chapter: 0,
    sentences: [],
    index: 0,
    playing: false,
    rate: 1,
    open: async (bookId, chapter, startSentenceId) => {
      const sentences = await db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).sortBy('id');
      sentences.sort((a, b) => a.block - b.block || a.idx - b.idx);
      const i = startSentenceId ? Math.max(0, sentences.findIndex((s) => s.id === startSentenceId)) : 0;
      token++;
      stopSpeaking();
      set({ bookId, chapter, sentences, index: i, playing: false });
    },
    play: () => void runFrom(get().index),
    pause: () => {
      token++;
      stopSpeaking();
      set({ playing: false });
    },
    toggle: () => (get().playing ? get().pause() : get().play()),
    next: () => {
      const i = Math.min(get().index + 1, get().sentences.length - 1);
      if (get().playing) void runFrom(i);
      else set({ index: i });
    },
    prev: () => {
      const i = Math.max(get().index - 1, 0);
      if (get().playing) void runFrom(i);
      else set({ index: i });
    },
    cosa: () => {
      const { index, bookId, sentences } = get();
      const target = get().playing ? index : Math.max(index, 0);
      const s = sentences[target];
      if (bookId && s) void recordEncounter({ sentenceId: s.id, bookId, kind: 'slowReplay', mode: 'listen' });
      void runFrom(target, Math.max(0.6, get().rate * 0.8));
    },
    segna: async () => {
      const { sentences, index, bookId } = get();
      const s = sentences[index];
      if (!s || !bookId) return;
      await saveSentence(s, 'segna');
      void recordEncounter({ sentenceId: s.id, bookId, kind: 'mark', mode: 'listen' });
    },
    setRate: (r) => set({ rate: r }),
    jumpTo: (sentenceId) => {
      const i = get().sentences.findIndex((s) => s.id === sentenceId);
      if (i < 0) return;
      if (get().playing) void runFrom(i);
      else set({ index: i });
    },
    stop: () => {
      token++;
      stopSpeaking();
      set({ bookId: undefined, sentences: [], index: 0, playing: false });
    }
  };
});
