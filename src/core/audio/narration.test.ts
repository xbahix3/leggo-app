import { describe, expect, it } from 'vitest';
import { markAt, type Mark } from './narration';

const marks: Mark[] = [
  ['b:0:0:0', 500, 2100],
  ['b:0:0:1', 2550, 4800],
  ['b:0:1:0', 5650, 7000]
];

describe('markAt', () => {
  it('finds the sentence that is playing', () => {
    expect(markAt(marks, 0)).toBe(0);
    expect(markAt(marks, 1000)).toBe(0);
    expect(markAt(marks, 2550)).toBe(1);
    expect(markAt(marks, 5000)).toBe(1);
    expect(markAt(marks, 6000)).toBe(2);
    expect(markAt(marks, 99999)).toBe(2);
  });

  it('counts a sentence as started a moment early, so a seek to its start lands on it', () => {
    expect(markAt(marks, 2530)).toBe(1);
  });
});
