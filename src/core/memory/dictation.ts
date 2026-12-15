/**
 * Dictation feedback (F-ME-03), with no score: each word of the sentence is marked as heard or
 * missed, and words you wrote that aren't in it are listed. Case and punctuation don't count;
 * a missing or wrong accent does, because it changes the word (e, è).
 */
export interface DictationWord {
  text: string;
  ok: boolean;
}

function words(s: string): string[] {
  return s
    .replace(/[’`´]/g, "'")
    .split(/[\s]+/)
    .flatMap((w) => w.split(/(?<=')/))
    .map((w) => w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
    .filter(Boolean);
}

export function compareDictation(target: string, typed: string): { words: DictationWord[]; extra: string[] } {
  const a = words(target);
  const b = words(typed);
  const key = (w: string) => w.toLowerCase();
  // Longest common subsequence over words.
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i]![j] = key(a[i]!) === key(b[j]!) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DictationWord[] = [];
  const extra: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && key(a[i]!) === key(b[j]!)) {
      out.push({ text: a[i]!, ok: true });
      i++;
      j++;
    } else if (j < b.length && (i >= a.length || dp[i]![j + 1]! >= dp[i + 1]![j]!)) extra.push(b[j++]!);
    else out.push({ text: a[i++]!, ok: false });
  }
  return { words: out, extra };
}
