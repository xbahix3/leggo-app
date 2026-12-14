/**
 * The parts of an on-device Piper voice that don't need the model: turning phonemes into the ids
 * the model reads, trimming and joining the sentences it returns, and writing a chapter file.
 */

export interface PiperConfig {
  audio: { sample_rate: number };
  inference?: { noise_scale?: number; length_scale?: number; noise_w?: number };
  phoneme_id_map: Record<string, number[]>;
}

/**
 * Piper's id sequence: start, then each phoneme followed by the pad, then the end. A phoneme of
 * more than one letter is written in ⟨ ⟩ in the word list (⟨aɪ⟩), as Piper's phonemizer gives it.
 */
export function phonemeIds(phonemes: string, map: Record<string, number[]>): number[] {
  const pad = map['_']?.[0] ?? 0;
  const bos = map['^']?.[0] ?? 1;
  const eos = map['$']?.[0] ?? 2;
  const ids = [bos, pad];
  const add = (token: string) => {
    const id = map[token];
    if (id) ids.push(...id, pad);
  };
  for (const part of phonemes.normalize('NFD').split(/(⟨[^⟩]+⟩)/)) {
    if (part.startsWith('⟨') && part.endsWith('⟩')) {
      const token = part.slice(1, -1);
      if (map[token]) add(token);
      else for (const ch of token) add(ch);
    } else for (const ch of part) add(ch);
  }
  ids.push(eos);
  return ids;
}

/** Drops the quiet edges around a sentence, so the gaps between sentences are Leggo's own. */
export function trimSilence(samples: Float32Array, rate: number, threshold = 0.01): Float32Array {
  const keep = Math.round(rate * 0.04);
  let a = 0;
  let b = samples.length - 1;
  while (a < b && Math.abs(samples[a]!) < threshold) a++;
  while (b > a && Math.abs(samples[b]!) < threshold) b--;
  return samples.subarray(Math.max(0, a - keep), Math.min(samples.length, b + keep + 1));
}

export const GAPS = { lead: 500, sentence: 450, paragraph: 850, tail: 700 };

export interface SentenceAudio {
  id: string;
  /** Paragraph number, so a new paragraph gets a longer pause. */
  block: number;
  samples: Float32Array;
}

/** Joins a chapter's sentences with pauses and returns the samples and where each sentence sits. */
export function joinChapter(parts: SentenceAudio[], rate: number): { samples: Float32Array; marks: [string, number, number][] } {
  const ms = (n: number) => Math.round((rate * n) / 1000);
  let total = ms(GAPS.lead) + ms(GAPS.tail);
  parts.forEach((p, i) => {
    total += p.samples.length;
    if (i > 0) total += ms(p.block !== parts[i - 1]!.block ? GAPS.paragraph : GAPS.sentence);
  });
  const out = new Float32Array(total);
  const marks: [string, number, number][] = [];
  let at = ms(GAPS.lead);
  parts.forEach((p, i) => {
    if (i > 0) at += ms(p.block !== parts[i - 1]!.block ? GAPS.paragraph : GAPS.sentence);
    out.set(p.samples, at);
    marks.push([p.id, Math.round((at / rate) * 1000), Math.round(((at + p.samples.length) / rate) * 1000)]);
    at += p.samples.length;
  });
  return { samples: out, marks };
}

/** A 16-bit mono WAV file. */
export function wavBlob(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (const s of samples) {
    const c = Math.max(-1, Math.min(1, s));
    v.setInt16(o, c < 0 ? c * 0x8000 : c * 0x7fff, true);
    o += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}
