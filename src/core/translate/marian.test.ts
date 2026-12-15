import { describe, expect, it } from 'vitest';
import { cleanTarget, greedyDecode, prepareSource, type Seq2Seq } from './marian';
import { corpusChrF } from './chrf';

/** A stand-in model that "translates" by echoing a fixed answer, one token per step. */
function scripted(answer: number[], vocab = 10, opts: { preferPad?: boolean } = {}): Seq2Seq<number[]> & { calls: number[][] } {
  const calls: number[][] = [];
  return {
    calls,
    encode: async (ids) => ids,
    next: async (_enc, decoded) => {
      calls.push([...decoded]);
      const scores = new Float32Array(vocab);
      const want = answer[decoded.length - 1] ?? 0;
      scores[want] = 5;
      if (opts.preferPad) scores[9] = 9;
      return scores;
    }
  };
}

describe('greedy decoding', () => {
  it('starts from the start token, stops at the end token and returns only the new tokens', async () => {
    const m = scripted([4, 5, 6, 0]);
    const out = await greedyDecode(m, [1, 2], { start: 9, eos: 0, banned: [9], maxTokens: 20 });
    expect(out).toEqual([4, 5, 6]);
    expect(m.calls[0]).toEqual([9]);
  });

  it('never picks a banned token, even when the model scores it highest', async () => {
    const out = await greedyDecode(scripted([3, 0], 10, { preferPad: true }), [1], { start: 9, eos: 0, banned: [9], maxTokens: 20 });
    expect(out).toEqual([3]);
  });

  it('stops at the length limit and when one token repeats', async () => {
    expect(await greedyDecode(scripted([1, 2, 3, 4, 5, 6, 7, 8, 1, 2]), [1], { start: 9, eos: 0, banned: [9], maxTokens: 4 })).toHaveLength(4);
    const stuck = await greedyDecode(scripted(new Array(50).fill(7)), [1], { start: 9, eos: 0, banned: [9], maxTokens: 50 });
    expect(stuck.length).toBeLessThan(15);
  });
});

describe('text around the model', () => {
  it('turns Italian quotation marks into plain ones and drops stray music notes', () => {
    expect(prepareSource('«Il treno parte dal binario sei», dice l’impiegato.')).toBe('"Il treno parte dal binario sei", dice l’impiegato.');
    expect(cleanTarget('♪ The train leaves from track six ♪ ♪ Says the clerk .')).toBe('The train leaves from track six Says the clerk.');
  });
});

describe('chrF', () => {
  it('is 100 for identical text and 0 for nothing in common', () => {
    expect(corpusChrF(['Marco lives in Rome.'], ['Marco lives in Rome.'])).toBeCloseTo(100);
    expect(corpusChrF(['xyz'], ['abc'])).toBe(0);
  });

  it('ranks a closer translation higher, and ignores spaces', () => {
    const ref = ['Then he looks at the clock.'];
    expect(corpusChrF(['Then he looks at the watch.'], ref)).toBeGreaterThan(corpusChrF(['Look at the watch.'], ref));
    expect(corpusChrF(['Then he looksat the clock.'], ref)).toBeCloseTo(100);
  });
});
