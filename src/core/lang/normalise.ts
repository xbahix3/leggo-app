/**
 * Turns written Italian into what a voice should say: numbers, times, ordinals, Roman numerals,
 * symbols and common abbreviations become words (VOICE_STRATEGY.md §5). The reader still shows the
 * original text; only the voice gets this.
 */

const UNITS = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
const TENS = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];

function below100(n: number): string {
  if (n < 20) return UNITS[n]!;
  const t = TENS[Math.floor(n / 10)]!;
  const u = n % 10;
  if (u === 0) return t;
  // Tens drop their last vowel before uno and otto: ventuno, trentotto.
  const stem = u === 1 || u === 8 ? t.slice(0, -1) : t;
  return stem + (u === 3 ? 'tré' : UNITS[u]!);
}

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const hundreds = h === 0 ? '' : h === 1 ? 'cento' : `${UNITS[h]}cento`;
  if (r === 0) return hundreds;
  let rest = below100(r);
  // cento + ottanta → centottanta, cento + otto → centotto.
  if (hundreds && rest.startsWith('o') && (r === 8 || (r >= 80 && r < 90))) return hundreds.slice(0, -1) + rest;
  if (hundreds && r === 3) rest = 'tré';
  return hundreds + rest;
}

/** A whole number in words, up to 999,999,999,999. Negative numbers start with "meno". */
export function numberToWords(input: number): string {
  if (!Number.isFinite(input)) return String(input);
  if (input < 0) return `meno ${numberToWords(-input)}`;
  const n = Math.floor(input);
  if (n === 0) return 'zero';
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const thousands = Math.floor((n % 1e6) / 1000);
  const rest = n % 1000;
  if (billions) parts.push(billions === 1 ? 'un miliardo' : `${numberToWords(billions)} miliardi`);
  if (millions) parts.push(millions === 1 ? 'un milione' : `${below1000(millions)} milioni`);
  let tail = '';
  if (thousands) tail += thousands === 1 ? 'mille' : `${below1000(thousands)}mila`;
  if (rest) tail += below1000(rest);
  if (tail.length > 3 && tail.endsWith('tre')) tail = `${tail.slice(0, -3)}tré`;
  if (tail) parts.push(tail);
  // A final "tre" in a compound keeps its accent (milletré); "tre" alone has none.
  return parts.join(' ').replace(/^tré$/, 'tre');
}

const ORDINALS = ['', 'primo', 'secondo', 'terzo', 'quarto', 'quinto', 'sesto', 'settimo', 'ottavo', 'nono', 'decimo'];

/** An ordinal in words, masculine or feminine: 3 → terzo, 21 → ventunesimo. */
export function ordinalToWords(n: number, feminine = false): string {
  let w: string;
  if (n >= 1 && n <= 10) w = ORDINALS[n]!;
  else {
    const c = numberToWords(n).replace(/\s/g, '');
    // ventitré → ventitreesimo, ventisei → ventiseiesimo, undici → undicesimo, mille → millesimo.
    if (c.endsWith('tré')) w = `${c.slice(0, -3)}treesimo`;
    else if (c.endsWith('sei')) w = `${c}esimo`;
    else w = `${c.slice(0, -1)}esimo`;
  }
  return feminine ? `${w.slice(0, -1)}a` : w;
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

/** Reads a Roman numeral, or returns null when the letters aren't a well-formed one. */
export function romanToNumber(s: string): number | null {
  if (!/^[IVXLCDM]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]!]!;
    const next = ROMAN[s[i + 1] ?? ''] ?? 0;
    total += v < next ? -v : v;
  }
  return toRoman(total) === s ? total : null;
}

function toRoman(n: number): string {
  const table: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, r] of table)
    while (n >= v) {
      out += r;
      n -= v;
    }
  return out;
}

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bsig\.ra\b/gi, 'signora'],
  [/\bsig\.na\b/gi, 'signorina'],
  [/\bsig\.(?=\s)/gi, 'signor'],
  [/\bdott\.ssa\b/gi, 'dottoressa'],
  [/\bdott\.(?=\s)/gi, 'dottor'],
  [/\bprof\.ssa\b/gi, 'professoressa'],
  [/\bprof\.(?=\s)/gi, 'professor'],
  [/\becc\./gi, 'eccetera'],
  [/\bp\.\s?es\./gi, 'per esempio'],
  [/\bpag\.(?=\s*\d)/gi, 'pagina'],
  [/\bn\.(?=\s*\d)/gi, 'numero'],
  [/\bkm\b/g, 'chilometri'],
  [/\bkg\b/g, 'chili']
];

/** Words before which a Roman numeral is a century or a regnal number, read as an ordinal. */
const ROMAN_CONTEXT = /^(secolo|sec\.)$/i;

/**
 * Normalises one sentence for a voice. Applies the lexicon first (longest terms first, whole
 * words only, case-insensitive), so a book can override any rule here.
 */
export function normaliseForSpeech(text: string, lexicon: { term: string; spoken: string }[] = []): string {
  let s = text;
  for (const { term, spoken } of [...lexicon].sort((a, b) => b.term.length - a.term.length)) {
    if (!term.trim()) continue;
    const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'), spoken);
  }
  for (const [re, w] of ABBREVIATIONS) s = s.replace(re, w);
  // Times: 8:30, 8.30 alle 8.30 → otto e trenta.
  s = s.replace(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b(?![.,]\d)/g, (_, h: string, m: string) => {
    const mm = Number(m);
    return `${numberToWords(Number(h))}${mm ? ` e ${numberToWords(mm)}` : ''}`;
  });
  // Ordinals written 1º, 2ª, 3°.
  s = s.replace(/\b(\d+)\s?([ºª°])/g, (_, n: string, mark: string) => ordinalToWords(Number(n), mark === 'ª'));
  // Money and percentages.
  s = s.replace(/€\s?(\d+(?:[.,]\d+)?)/g, '$1 euro').replace(/(\d)\s?€/g, '$1 euro');
  s = s.replace(/(\d)\s?%/g, '$1 per cento');
  s = s.replace(/\s&\s/g, ' e ');
  // Roman numerals: "XIX secolo", "secolo XIX", "Luigi XIV", "Papa Giovanni XXIII".
  s = s.replace(/\b([IVXLCDM]{1,7})\b(\s+)(secolo|sec\.)/g, (m, r: string, sp: string, word: string) => {
    const n = romanToNumber(r);
    return n ? `${ordinalToWords(n)}${sp}${word === 'sec.' ? 'secolo' : word}` : m;
  });
  s = s.replace(/(\p{Lu}\p{Ll}+|secolo)\s+([IVXLCDM]{1,7})\b/gu, (m, before: string, r: string) => {
    const n = romanToNumber(r);
    if (!n || (r.length === 1 && r !== 'I' && r !== 'V' && r !== 'X')) return m;
    if (!ROMAN_CONTEXT.test(before) && !/^\p{Lu}/u.test(before)) return m;
    return `${before} ${ordinalToWords(n)}`;
  });
  // Numbers with thousands dots (1.250) and decimal commas (3,5).
  s = s.replace(/\b\d{1,3}(?:\.\d{3})+\b/g, (m) => m.replace(/\./g, ''));
  s = s.replace(/\b(\d+),(\d+)\b/g, (_, a: string, b: string) => `${numberToWords(Number(a))} virgola ${b.split('').length <= 2 ? numberToWords(Number(b)) : b.split('').map((d) => UNITS[Number(d)]).join(' ')}`);
  s = s.replace(/\b\d+\b/g, (m) => numberToWords(Number(m)));
  return s.replace(/\s{2,}/g, ' ').trim();
}
