import { describe, expect, it } from 'vitest';
import { joinChapter, phonemeIds, trimSilence, wavBlob, GAPS } from './piper';

const map: Record<string, number[]> = { _: [0], '^': [1], $: [2], ' ': [3], a: [14], k: [23], 'ˈ': [120], 'ː': [122], '̀': [50], e: [18] };

describe('phonemeIds', () => {
  it('starts, pads each phoneme and ends as Piper does', () => {
    expect(phonemeIds('kˈaː', map)).toEqual([1, 0, 23, 0, 120, 0, 14, 0, 122, 0, 2]);
  });
  it('decomposes accented letters and skips unknown symbols', () => {
    expect(phonemeIds('è?', map)).toEqual([1, 0, 18, 0, 50, 0, 2]);
  });
  it('reads a phoneme of two letters as one where the voice has it', () => {
    expect(phonemeIds('k⟨ae⟩', { ...map, ae: [60] })).toEqual([1, 0, 23, 0, 60, 0, 2]);
    expect(phonemeIds('k⟨ae⟩', map)).toEqual([1, 0, 23, 0, 14, 0, 18, 0, 2]);
  });
});

describe('chapters', () => {
  it('trims quiet edges but keeps a short margin', () => {
    const s = new Float32Array(1000);
    s.fill(0.5, 400, 600);
    const t = trimSilence(s, 1000);
    expect(t.length).toBe(200 + 2 * 40);
  });
  it('joins sentences with longer pauses between paragraphs and marks each one', () => {
    const one = new Float32Array(100).fill(0.1);
    const { samples, marks } = joinChapter(
      [
        { id: 'a', block: 0, samples: one },
        { id: 'b', block: 0, samples: one },
        { id: 'c', block: 1, samples: one }
      ],
      1000
    );
    expect(marks[0]).toEqual(['a', GAPS.lead, GAPS.lead + 100]);
    expect(marks[1]![1] - marks[0]![2]).toBe(GAPS.sentence);
    expect(marks[2]![1] - marks[1]![2]).toBe(GAPS.paragraph);
    expect(samples.length).toBe(marks[2]![2] + GAPS.tail);
  });
  it('writes a 16-bit mono WAV file', async () => {
    const blob = wavBlob(new Float32Array([0, 1, -1]), 22050);
    const buf = new DataView(await blob.arrayBuffer());
    expect(blob.size).toBe(44 + 6);
    expect(buf.getUint32(24, true)).toBe(22050);
    expect(buf.getInt16(46, true)).toBe(32767);
    expect(buf.getInt16(48, true)).toBe(-32768);
  });
});
