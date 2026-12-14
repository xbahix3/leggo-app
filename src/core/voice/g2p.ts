/**
 * Italian text to phonemes, in the form the Piper voices were trained on (eSpeak NG's IPA output).
 * Words in the pronunciation list (built from eSpeak NG in CI, see scripts/build-voice-lexicon.mjs)
 * are read from it; any other word goes through the spelling rules below, which follow the same
 * conventions: the stress mark sits just before the stressed vowel, doubled stops take the length
 * mark (tː) and other doubled consonants are written twice (ll, ss), an unstressed u is ʊ and a
 * final unstressed i is ɪ.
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
/** Doubled, these take the length mark (tː); other consonants are written twice (ll, ss). */
const LENGTHENED = new Set(['p', 'b', 't', 'd', 'k', 'ɡ']);

interface Seg {
  p: string;
  vowel?: boolean;
  quality?: string;
  accented?: boolean;
  /** An unstressed i before another vowel: it doesn't count for stress and may be a glide. */
  glide?: boolean;
}

/**
 * Splits a lowercase word into sounds, following eSpeak NG's Italian conventions: c and g soften
 * before e and i, gn and gl(i) are palatal, s is voiced between vowels and before voiced
 * consonants, z is ts (dz at the start), and an i before another vowel is a glide only right
 * after the word's first consonants (piede, chiuso), a u only at the start (uomo) or after q and g.
 */
function segments(word: string): Seg[] {
  const letters: { c: string; acc?: string }[] = [...word].map((ch) => {
    const a = ACCENTED[ch];
    return a ? { c: a[0], acc: a[1] } : { c: ch };
  });
  const at = (i: number) => letters[i]?.c ?? '';
  const isV = (i: number) => VOWELS.has(at(i));
  const plainI = (i: number) => at(i) === 'i' && !letters[i]!.acc;
  const out: Seg[] = [];
  const push = (p: string) => out.push({ p });
  const seenVowel = () => out.some((x) => x.vowel);

  for (let i = 0; i < letters.length; i++) {
    const c = at(i);
    const n = at(i + 1);
    if (VOWELS.has(c)) {
      const acc = letters[i]!.acc;
      // i or u before a vowel in the first syllable: a glide (piede, schiena; uomo).
      // Not in a two-vowel ending like zio, mia, via, where the i carries the stress.
      if (!acc && isV(i + 1) && i + 2 < letters.length && !seenVowel() && ((c === 'i' && out.length > 0) || (c === 'u' && out.length === 0))) {
        push(c === 'i' ? 'j' : 'w');
        continue;
      }
      // "au" is one sound, a diphthong the voice has its own phoneme for (causa, aula).
      const prev = out[out.length - 1];
      if (c === 'u' && !acc && prev?.vowel && prev.p === 'a' && !prev.accented) {
        prev.p = prev.quality = '⟨aʊ⟩';
        continue;
      }
      out.push({ p: c, vowel: true, quality: acc ?? c, accented: !!acc, glide: c === 'i' && !acc && isV(i + 1) });
      continue;
    }
    if (n === c && c !== 'c' && c !== 'g' && c !== 'z' && c !== 'q') {
      // A doubled consonant.
      const sound = c === 'h' ? '' : c === 'j' ? 'j' : c === 'x' ? 'ks' : c;
      if (LENGTHENED.has(sound)) push(`${sound}ː`);
      else if (sound === 'r') push('rɾ');
      else if (sound) push(sound + sound);
      i += 1;
      continue;
    }
    switch (c) {
      case 'h':
        break;
      case 'c': {
        const gem = n === 'c' || n === 'q';
        const j = gem ? i + 1 : i;
        const after = at(j + 1);
        if (n === 'q') {
          push('kː');
          i = j;
          if (at(i + 1) === 'u') {
            push('w');
            i += 1;
          }
        } else if (after === 'h') {
          push(gem ? 'kː' : 'k');
          i = j + 1;
        } else if (FRONT.has(after)) {
          push(gem ? 'tʃː' : 'tʃ');
          // "cia", "cio", "ciu": the i only marks the soft c.
          if (plainI(j + 1) && isV(j + 2)) i = j + 1;
          else i = j;
        } else {
          push(gem ? 'kː' : 'k');
          i = j;
        }
        break;
      }
      case 'g': {
        const gem = n === 'g';
        const j = gem ? i + 1 : i;
        const after = at(j + 1);
        if (!gem && after === 'n') {
          push('ɲ');
          i = j + 1;
        } else if (!gem && after === 'l' && at(j + 2) === 'i') {
          push('ʎ');
          if (plainI(j + 2) && isV(j + 3)) i = j + 2;
          else i = j + 1; // "gli": the i is the vowel
        } else if (after === 'h') {
          push(gem ? 'ɡː' : 'ɡ');
          i = j + 1;
        } else if (FRONT.has(after)) {
          push(gem ? 'dʒː' : 'dʒ');
          if (plainI(j + 1) && isV(j + 2)) i = j + 1;
          else i = j;
        } else if (!gem && after === 'u' && isV(j + 2)) {
          push('ɡ');
          push('w');
          i = j + 1;
        } else {
          push(gem ? 'ɡː' : 'ɡ');
          i = j;
        }
        break;
      }
      case 's': {
        if (n === 'c' && FRONT.has(at(i + 2))) {
          push('ʃ');
          if (plainI(i + 2) && isV(i + 3)) i += 2;
          else i += 1;
        } else if (n === 'c' && at(i + 2) === 'h') {
          push('s');
          push('k');
          i += 2;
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
          push('tsː');
          i += 1;
        } else push(i === 0 ? 'dz' : 'ts');
        break;
      case 'q':
        push(n === 'q' ? 'kː' : 'k');
        if (n === 'q') i += 1;
        if (at(i + 1) === 'u') {
          push('w');
          i += 1;
        }
        break;
      case 'x':
        push('ks');
        break;
      case 'j':
      case 'y':
        if (isV(i + 1)) push('j');
        else out.push({ p: 'i', vowel: true, quality: 'i' });
        break;
      case 'w':
        push('v');
        break;
      case 'k':
        push('k');
        break;
      case 'r':
        // A tap (ɾ), except between vowels, unless a stressed last vowel follows (farà).
        push(isV(i - 1) && isV(i + 1) && !(i + 2 === letters.length && letters[i + 1]!.acc) ? 'r' : 'ɾ');
        break;
      default:
        if (/[a-z]/.test(c)) push(c === 'g' ? 'ɡ' : c);
    }
  }
  return out;
}

/** Endings stressed on the third syllable from the end. */
const ANTEPENULT = /(?:[bv]il[ei]|ic[aoi]|ich[ei]|issim[aoie]|evol[ei]|ograf[aoi]|olog[ao])$/;

/** Pronounces one word that is not in the list, by the spelling rules. */
export function wordByRules(word: string): string {
  const segs = segments(word.toLowerCase());
  // An unstressed i before a vowel doesn't count as a syllable for stress (abbiano), unless it is
  // the only candidate (zio, mia).
  let nuclei = segs.map((s, i) => (s.vowel && !s.glide ? i : -1)).filter((i) => i >= 0);
  const firstGlide = segs.findIndex((s) => s.glide);
  if (nuclei.length <= 1 && firstGlide >= 0 && !segs.some((s) => s.accented)) {
    segs[firstGlide]!.glide = false;
    nuclei = segs.map((s, i) => (s.vowel && !s.glide ? i : -1)).filter((i) => i >= 0);
  }
  if (nuclei.length === 0) return segs.map((s) => s.p).join('');
  let stressed = segs.findIndex((s) => s.vowel && s.accented);
  if (stressed < 0) {
    // Usually the next-to-last syllable; some endings put it one further back (accessibile, pratico).
    const back = nuclei.length >= 3 && ANTEPENULT.test(word.toLowerCase());
    stressed = nuclei.length === 1 ? nuclei[0]! : nuclei[nuclei.length - (back ? 3 : 2)]!;
  }
  const lastVowel = segs.reduce((k, s, i) => (s.vowel ? i : k), -1);
  return segs
    .map((s, i) => {
      if (!s.vowel) {
        if (s.p === 'n' && segs[i + 1]?.p.startsWith('ɡ')) return 'ŋ';
        return s.p;
      }
      // An i before another vowel in its own syllable glides into it (zio dzˈiʲo).
      const hiatus = s.p === 'i' && segs[i + 1]?.vowel ? 'ʲ' : '';
      if (i === stressed) return `ˈ${s.quality ?? s.p}${hiatus}`;
      if (s.glide && segs[i - 1]?.vowel) return 'j';
      if (s.glide && i + 1 === stressed && segs[i - 1]?.p !== 'ts') return 'j';
      if (s.p === 'u') return 'ʊ';
      if (s.p === 'i' && i === lastVowel) return 'ɪ';
      return s.p + hiatus;
    })
    .join('');
}

/** Words written with an apostrophe that leave only a consonant or two before the next word. */
const ELIDED: Record<string, string> = {
  "l'": 'l',
  "un'": 'ʊn',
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
  "mezz'": 'medzː',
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
    const tail = wordToPhonemes(rest, lexicon);
    return prefix + (tail.includes('ˈ') ? tail : tail.replace('ˌ', 'ˈ'));
  }
  return wordByRules(w.replace(/'/g, ''));
}

/** Gives a word that the list leaves unstressed, like "tu" or "c'era", its full stress. */
function fullStress(ipa: string): string {
  if (ipa.includes('ˈ')) return ipa;
  if (ipa === 'e') return 'ˈɛ';
  const stressed = ipa.includes('ˌ') ? ipa.replace('ˌ', 'ˈ') : ipa.replace(/(⟨[^⟩]+⟩|[aeiouɛɔʊɪ])/, 'ˈ$1');
  return stressed.replace('ˈʊ', 'ˈu').replace('ˈɪ', 'ˈi');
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
  for (const [k, part] of parts.entries()) {
    if (!part) continue;
    if (CLAUSE_MARKS.test(part) && part.length === 1) {
      out = out.replace(/\s+$/, '');
      if (out && !/[,.;:!?…]$/.test(out)) out += part;
      out += ' ';
      continue;
    }
    const words = part
      .split(/\s+/)
      .map((w) => w.replace(/^'+|'+$/g, (m) => (w === "po'" ? m : '')))
      .filter((w) => /[a-zà-ú]/i.test(w));
    // The last word of a sentence is spoken in full, even a small one ("La fai tu."), but not
    // before a comma ("Bravo tu, risponde").
    const mark = parts.slice(k + 1).find((p) => p.trim()) ?? '';
    const sentenceEnd = !mark || /^[.!?…]/.test(mark);
    words.forEach((w, i) => {
      const ipa = wordToPhonemes(w, lexicon);
      out += (sentenceEnd && i === words.length - 1 ? fullStress(ipa) : ipa) + ' ';
    });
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
