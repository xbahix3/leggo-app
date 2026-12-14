/**
 * The system voice (Web Speech API). Used only for instant, in-app playback of a word or a
 * sentence. It cannot be captured to a file, so it never plays with the screen locked.
 * Locked listening uses prepared audio files (ARCHITECTURE.md §6).
 */

export interface SpeakOptions {
  rate?: number;
  onBoundary?: (charIndex: number) => void;
}

function synth(): SpeechSynthesis | undefined {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined;
}

export function italianVoices(): SpeechSynthesisVoice[] {
  const s = synth();
  if (!s) return [];
  return s.getVoices().filter((v) => v.lang.toLowerCase().startsWith('it'));
}

/** Prefer an enhanced or premium Italian voice when the device has one. */
export function bestItalianVoice(): SpeechSynthesisVoice | undefined {
  const voices = italianVoices();
  const score = (v: SpeechSynthesisVoice) =>
    (/premium|enhanced|natural|neural/i.test(v.name) ? 4 : 0) + (v.localService ? 2 : 0) + (v.lang === 'it-IT' ? 1 : 0);
  return [...voices].sort((a, b) => score(b) - score(a))[0];
}

export function hasSystemVoice(): boolean {
  return Boolean(synth());
}

export function speak(text: string, opts: SpeakOptions = {}): Promise<void> {
  const s = synth();
  if (!s) return Promise.reject(new Error('no-speech'));
  s.cancel();
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT';
    const v = bestItalianVoice();
    if (v) u.voice = v;
    u.rate = opts.rate ?? 1;
    u.onend = () => resolve();
    u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? resolve() : reject(new Error(e.error)));
    if (opts.onBoundary) u.onboundary = (e) => opts.onBoundary!(e.charIndex);
    s.speak(u);
  });
}

export function stopSpeaking(): void {
  synth()?.cancel();
}
