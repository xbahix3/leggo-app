/**
 * Italian text to phonemes, in the form the Piper voices were trained on (eSpeak NG's IPA output).
 * Words in the pronunciation list (built from eSpeak NG in CI, see scripts/build-voice-lexicon.mjs)
 * are read from it; any other word goes through the spelling rules below, which follow the same
 * conventions: the stress mark sits just before the stressed vowel, a stressed vowel in an open
 * syllable before the last one is long, and double consonants are written twice.
 */

export type PhonemeLexicon = ReadonlyMap<string, string>;

const ACCENTED: Record<string, [letter: string, quality: string]> = {
  à: ['a', 'a'],
  á: ['a', 'a'],
  è: ['e', 'ɛ'],
  é: ['e', 'e'],
  ì: ['i', 'i'],
  í: ['i', 'i'],
  î: ['i', 'i'],
  ò: ['o', 'ɔ'],
  ó: ['o', 'o'],
  ù: ['u', 'u'],
  ú: ['u', 'u']
};
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const FRONT = new Set(['e', 'i']);
const VOICED_AFTER_S = new Set(['b', 'd', 'g', 'l', 'm', 'n', 'r', 'v']);
const ONSET_FIRST = new Set(['p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v']);

interface Seg {
  p: string;
  vowel?: boolean;
  /** For i and u: may become a glide before another vowel. */
  glideable?: boolean;
  quality?: string;
  accented?: boolean;
}

/** Splits a lowercase word into sounds. */
function segments(word: string): Seg[] {
  const letters: { c: string; acc?: string }[] = [...word].map((ch) => {
    const a = ACCENTED[ch];
    return a ? { c: a[0], acc: a[1] } : { c: ch };
  });
  const at = (i: number) => letters[i]?.c ?? '';
  const isV = (i: number) => VOWELS.has(at(i));
  const out: Seg[] = [];
  const push = (p: string) => out.push({ p });

  for (let i = 0; i < letters.length; i++) {
    const c = at(i);
    const n = at(i + 1);
    const doubled = n === c && !VOWELS.has(c);
    if (doubled && c !== 'c' && c !== 'g' && c !== 'z' && c !== 's') {
      push(c === 'q' ? 'k' : c);
      continue; // the second letter is written on its own
    }
    if (VOWELS.has(c)) {
      const acc = letters[i]!.acc;
      out.push({
        p: c,
        vowel: true,
        glideable: (c === 'i' || c === 'u') && !acc,
        quality: acc ?? (c === 'e' ? 'e' : c === 'o' ? 'o' : c),
        accented: !!acc
      });
      continue;
    }
    switch (c) {
      case 'h':
        break;
      case 'c': {
        const gem = n === 'c';
        const j = gem ? i + 1 : i;
        const after = at(j + 1);
        if (after === 'h') {
          push(gem ? 'kk' : 'k');
          i = j + 1;
        } else if (FRONT.has(after)) {
          push(gem ? 'ttʃ' : 'tʃ');
          // "cia", "cio", "ciu": the i only marks the soft c.
          if (after === 'i' && !letters[j + 1]!.acc && isV(j + 2)) i = j + 1;
          else i = j;
        } else {
          push(gem ? 'kk' : 'k');
          i = j;
        }
        break;
      }
      case 'g': {
        const gem = n === 'g';
        const j = gem ? i + 1 : i;
        const after = at(j + 1);
        if (!gem && after === 'n') {
          push('ɲɲ');
          i = j + 1;
        } else if (!gem && after === 'l' && at(j + 2) === 'i') {
          push('ʎʎ');
          if (isV(j + 3) && !letters[j + 2]!.acc) i = j + 2;
          else i = j + 1; // "gli": the i is the vowel
        } else if (after === 'h') {
          push(gem ? 'ɡɡ' : 'ɡ');
          i = j + 1;
        } else if (FRONT.has(after)) {
          push(gem ? 'ddʒ' : 'dʒ');
          if (after === 'i' && !letters[j + 1]!.acc && isV(j + 2)) i = j + 1;
          else i = j;
        } else if (!gem && after === 'u' && isV(j + 2)) {
          push('ɡ');
          out.push({ p: 'w' });
          i = j + 1;
        } else {
          push(gem ? 'ɡɡ' : 'ɡ');
          i = j;
        }
        break;
      }
      case 's': {
        if (n === 'c' && FRONT.has(at(i + 2))) {
          push(i === 0 ? 'ʃ' : 'ʃʃ');
          if (at(i + 2) === 'i' && !letters[i + 2]!.acc && isV(i + 3)) i += 2;
          else i += 1;
        } else if (n === 's') {
          push('ss');
          i += 1;
        } else if (i > 0 && isV(i - 1) && isV(i + 1)) {
          push('z');
        } else if (VOICED_AFTER_S.has(n)) {
          push('z');
        } else {
          push('s');
        }
        break;
      }
      case 'z':
        if (n === 'z') {
          push('tts');
          i += 1;
        } else push(i === 0 ? 'dz' : 'ts');
        break;
      case 'q':
        push('k');
        if (n === 'u') {
          out.push({ p: 'w' });
          i += 1;
        }
        break;
      case 'x':
        push('ks');
        break;
      case 'j':
      case 'y':
        if (isV(i + 1)) out.push({ p: 'j' });
        else out.push({ p: 'i', vowel: true, quality: 'i' });
        break;
      case 'w':
        push('v');
        break;
      default:
        if (/[a-zɡ]/.test(c)) push(c === 'g' ? 'ɡ' : c);
    }
  }
  return out;
}

/** Turns an unstressed i or u before another vowel into j or w, but keeps at least one vowel. */
function glides(segs: Seg[]): void {
  for (let k = 0; k < segs.length - 1; k++) {
    const s = segs[k]!;
    if (!s.vowel || !s.glideable) continue;
    if (!segs[k + 1]!.vowel) continue;
    const vowels = segs.filter((x) => x.vowel).length;
    if (vowels <= 2) {
      // Two-vowel words like "zio", "mia", "due" keep both vowels and stress the first.
      const accentLater = segs.slice(k + 1).some((x) => x.accented);
      if (!accentLater) continue;
    }
    s.vowel = false;
    s.p = s.p === 'i' ? 'j' : 'w';
  }
}

const CLOSING = new Set(['kk', 'ɡɡ', 'ss', 'tts', 'ttʃ', 'ddʒ', 'ɲɲ', 'ʎʎ', 'ʃʃ', 'ks']);

/** True when the consonants after a vowel can all start the next syllable, so the vowel's syllable is open. */
function opensNext(after: Seg[]): boolean {
  const cons: string[] = [];
  for (const s of after) {
    if (s.vowel) break;
    cons.push(s.p);
  }
  const core = cons.filter((p) => p !== 'j' && p !== 'w');
  if (core.length === 0) return true;
  if (core.length === 1) return !CLOSING.has(core[0]!);
  if (core.length === 2) return ONSET_FIRST.has(core[0]!) && (core[1] === 'r' || core[1] === 'l');
  return false;
}

/** Pronounces one word that is not in the list, by the spelling rules. */
export function wordByRules(word: string): string {
  const segs = segments(word.toLowerCase());
  glides(segs);
  const vowelIdx = segs.map((s, i) => (s.vowel ? i : -1)).filter((i) => i >= 0);
  if (vowelIdx.length === 0) return segs.map((s) => s.p).join('');
  let stressed = segs.findIndex((s) => s.vowel && s.accented);
  if (stressed < 0) stressed = vowelIdx.length === 1 ? vowelIdx[0]! : vowelIdx[vowelIdx.length - 2]!;
  const last = vowelIdx[vowelIdx.length - 1];
  return segs
    .map((s, i) => {
      if (!s.vowel) return s.p;
      if (i !== stressed) return s.p === 'e' || s.p === 'o' ? s.p : s.quality ?? s.p;
      const long = i !== last && opensNext(segs.slice(i + 1));
      return `ˈ${s.quality ?? s.p}${long ? 'ː' : ''}`;
    })
    .join('');
}

/** Words written with an apostrophe that leave only a consonant or two before the next word. */
const ELIDED: Record<string, string> = {
  "l'": 'l',
  "un'": 'un',
  "d'": 'd',
  "c'": 'tʃ',
  "s'": 's',
  "m'": 'm',
  "t'": 't',
  "v'": 'v',
  "n'": 'n',
  "dell'": 'dell',
  "all'": 'all',
  "dall'": 'dall',
  "nell'": 'nell',
  "sull'": 'sull',
  "quest'": 'kwest',
  "quell'": 'kwell',
  "buon'": 'bwon',
  "bell'": 'bɛll',
  "sant'": 'sant',
  "senz'": 'sents',
  "anch'": 'ank',
  "com'": 'kom',
  "dov'": 'dov',
  "cos'": 'kɔz',
  "tutt'": 'tutt',
  "nient'": 'njɛnt',
  "mezz'": 'mɛddz',
  "qual'": 'kwal'
};

/** Pronounces one word, from the list where it is there. */
export function wordToPhonemes(word: string, lexicon: PhonemeLexicon): string {
  const w = word.toLowerCase().replace(/[’`]/g, "'");
  if (!w) return '';
  const known = lexicon.get(w);
  if (known) return known;
  if (w === "po'") return 'pˈɔ';
  const apo = w.indexOf("'");
  if (apo > 0 && apo < w.length - 1) {
    const head = w.slice(0, apo + 1);
    const rest = w.slice(apo + 1);
    const prefix = ELIDED[head] ?? wordByRules(head.slice(0, -1)).replace(/ˈ/g, '').replace(/ː/g, '');
    return prefix + wordToPhonemes(rest, lexicon);
  }
  return wordByRules(w.replace(/'/g, ''));
}

/** Marks that end a stretch of speech; Piper's voices have a sound id for each. */
const CLAUSE_MARKS = /([,.;:!?…])/;

/**
 * Pronounces a sentence: words separated by spaces, with the punctuation that shapes the voice's
 * rhythm kept after the word it follows, as Piper's own phonemizer does.
 */
export function textToPhonemes(text: string, lexicon: PhonemeLexicon): string {
  const cleaned = text
    .replace(/[«»“”"„()[\]{}*_]/g, ' ')
    .replace(/[–—-]+/g, ' , ')
    .replace(/\.{3}/g, '…')
    .replace(/[’`]/g, "'");
  const parts = cleaned.split(CLAUSE_MARKS);
  let out = '';
  for (const part of parts) {
    if (!part) continue;
    if (CLAUSE_MARKS.test(part) && part.length === 1) {
      out = out.replace(/\s+$/, '');
      if (out && !/[,.;:!?…]$/.test(out)) out += part;
      out += ' ';
      continue;
    }
    const words = part.split(/\s+/).filter(Boolean);
    for (const w of words) {
      const clean = w.replace(/^'+|'+$/g, (m) => (w === "po'" ? m : ''));
      if (!/[a-zà-ú]/i.test(clean)) continue;
      out += wordToPhonemes(clean, lexicon) + ' ';
    }
  }
  return out.trim();
}

/** Reads the shipped list: one word per line, a tab, then its phonemes. */
export function parseLexicon(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) map.set(line.slice(0, tab), line.slice(tab + 1).trim());
  }
  return map;
}
