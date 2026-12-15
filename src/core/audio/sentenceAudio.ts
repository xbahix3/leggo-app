import type { Sentence } from '../doc/model';
import { chapterNarration, narrationBlob } from './narration';
import { speak, stopSpeaking } from './speech';

/**
 * Plays one sentence: the slice of a prepared narration when the chapter has one (Paola, offline
 * once prepared), otherwise the phone's own voice. Used by review and practice.
 */
let current: { audio: HTMLAudioElement; url: string } | null = null;

export function stopSentence(): void {
  stopSpeaking();
  if (current) {
    current.audio.pause();
    URL.revokeObjectURL(current.url);
    current = null;
  }
}

export async function playSentence(s: Sentence, rate = 1): Promise<'narration' | 'voice'> {
  stopSentence();
  const n = await chapterNarration(s.bookId, s.chapter).catch(() => undefined);
  const mark = n?.marks.find((m) => m[0] === s.id);
  if (n && mark) {
    try {
      const blob = n.blob ?? (await narrationBlob(n));
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      current = { audio, url };
      audio.playbackRate = rate;
      await new Promise<void>((resolve, reject) => {
        audio.onloadedmetadata = () => {
          audio.currentTime = mark[1] / 1000;
          audio.play().catch(reject);
        };
        audio.ontimeupdate = () => {
          if (audio.currentTime * 1000 >= mark[2]) {
            audio.pause();
            resolve();
          }
        };
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('audio'));
      });
      return 'narration';
    } catch {
      // Fall back to the phone's voice below.
    }
  }
  await speak(s.text, { rate });
  return 'voice';
}
