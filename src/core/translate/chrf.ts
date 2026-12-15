/**
 * chrF (Popović 2015): an F-score over character n-grams of 1 to 6, recall weighted twice as much
 * as precision, spaces ignored. 0 to 100, higher is closer. Computed over a whole set of sentences,
 * as sacreBLEU does, so CI and the app report the same kind of number.
 */
const N = 6;
const BETA = 2;

function grams(text: string, n: number): Map<string, number> {
  const s = [...text.replace(/\s+/g, '')];
  const m = new Map<string, number>();
  for (let i = 0; i + n <= s.length; i++) {
    const g = s.slice(i, i + n).join('');
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

export function corpusChrF(hyps: string[], refs: string[]): number {
  const match = new Array<number>(N).fill(0);
  const hypTotal = new Array<number>(N).fill(0);
  const refTotal = new Array<number>(N).fill(0);
  hyps.forEach((h, i) => {
    for (let n = 1; n <= N; n++) {
      const hg = grams(h, n);
      const rg = grams(refs[i] ?? '', n);
      for (const [g, c] of hg) {
        hypTotal[n - 1]! += c;
        match[n - 1]! += Math.min(c, rg.get(g) ?? 0);
      }
      for (const c of rg.values()) refTotal[n - 1]! += c;
    }
  });
  let p = 0;
  let r = 0;
  let k = 0;
  for (let n = 0; n < N; n++) {
    if (hypTotal[n] === 0 && refTotal[n] === 0) continue;
    p += hypTotal[n] ? match[n]! / hypTotal[n]! : 0;
    r += refTotal[n] ? match[n]! / refTotal[n]! : 0;
    k++;
  }
  if (!k) return 0;
  p /= k;
  r /= k;
  if (p + r === 0) return 0;
  return (100 * (1 + BETA * BETA) * p * r) / (BETA * BETA * p + r);
}
