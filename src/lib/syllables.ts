/**
 * Rule-based Italian syllabifier and stress guide. See ARCHITECTURE.md §5.
 * Dictionary entries can override the result for exceptions.
 */

export interface Pronunciation {
  syllables: string[];
  /** 0-based index of the stressed syllable. */
  stress: number;
  /** Human-readable guide, stressed syllable in capitals: "GAT-to". */
  guide: string;
}

const VOWELS = "aeiouàèéìíòóùú";
const ACCENTED = "àèéìíòóùú";
const isVowel = (c: string | undefined): boolean => !!c && VOWELS.includes(c);

// Consonant pairs that always begin a syllable together.
const ONSET_CLUSTERS = new Set([
  "ch", "gh", "gn", "gl", "sc", "qu", "gu",
  "bl", "br", "cl", "cr", "dr", "fl", "fr", "gr", "pl", "pr", "tr", "vr",
]);

/**
 * Split a word into syllables. Works on the letters only; the elision apostrophe
 * (if any) is kept on the last syllable.
 */
export function syllabify(word: string): string[] {
  const w = word.normalize("NFC").toLowerCase();
  const apostrophe = /['’]$/.test(w) ? "'" : "";
  const letters = w.replace(/['’]$/, "");
  if (letters.length === 0) return [];

  // Treat "i"/"u" after c/g/sc/q before another vowel as part of the onset
  // (cia, gio, sciu, qua): the glide is not a nucleus of its own.
  const chars = [...letters];
  const nucleus: boolean[] = chars.map((c) => isVowel(c));
  for (let i = 0; i < chars.length - 1; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    const prev = chars[i - 1];
    if (c === "i" && isVowel(next) && (prev === "c" || prev === "g") ) nucleus[i] = false;
    if (c === "i" && isVowel(next) && prev === "l" && chars[i - 2] === "g") nucleus[i] = false;
    if (c === "u" && isVowel(next) && (prev === "q" || prev === "g")) nucleus[i] = false;
  }

  // Group adjacent nucleus vowels: rising/falling diphthongs stay together unless
  // both vowels are "strong" (a, e, o) or the weak one carries the accent.
  const strong = (c: string) => "aeoàèéòó".includes(c);
  const syllables: string[] = [];
  let current = "";
  let i = 0;
  while (i < chars.length) {
    // Collect the onset (consonants and glides) up to the next nucleus.
    let onset = "";
    while (i < chars.length && !nucleus[i]) onset += chars[i++];
    if (i >= chars.length) {
      // Trailing consonants belong to the previous syllable.
      if (syllables.length > 0) syllables[syllables.length - 1] += onset;
      else syllables.push(onset);
      break;
    }
    // Nucleus: one vowel, possibly a diphthong.
    let nuc = chars[i++]!;
    while (i < chars.length && nucleus[i]) {
      const prevV = nuc[nuc.length - 1]!;
      const v = chars[i]!;
      const hiatus = (strong(prevV) && strong(v)) || ACCENTED.includes(v) && !strong(v) || "ìíùú".includes(prevV);
      if (hiatus) break;
      nuc += v;
      i++;
    }
    current = onset + nuc;

    // Coda: decide how many of the following consonants stay with this syllable.
    let j = i;
    while (j < chars.length && !nucleus[j]) j++;
    const cluster = chars.slice(i, j).join("");
    // Glides (the "i" of "glia", the "u" of "qua") belong to the next onset;
    // only the consonants decide where the split falls.
    const consonants = cluster.replace(/[aeiouàèéìíòóùú]+$/u, "");
    if (j >= chars.length) {
      // End of word: everything is coda.
      current += cluster;
      i = j;
    } else if (consonants.length >= 2) {
      const pair = consonants.slice(0, 2);
      const sPlusConsonant = consonants[0] === "s" && consonants[1] !== "s";
      if (sPlusConsonant) {
        // s + consonant opens the next syllable: pa-sta, mo-stra, pe-sce.
      } else if (consonants.length === 2 && ONSET_CLUSTERS.has(pair)) {
        // The whole pair is the next onset: li-bro, fi-glio, o-gni.
      } else {
        // Otherwise the first consonant closes this syllable: gat-to, can-to, sem-pre.
        current += consonants[0];
        i += 1;
      }
    }
    syllables.push(current);
    current = "";
  }
  if (apostrophe && syllables.length > 0) syllables[syllables.length - 1] += apostrophe;
  return syllables.filter((s) => s.length > 0);
}

/** Default stress: written accent wins, else penultimate (or the only syllable). */
export function defaultStress(syllables: string[]): number {
  const accented = syllables.findIndex((s) => [...s].some((c) => ACCENTED.includes(c)));
  if (accented >= 0) return accented;
  if (syllables.length <= 1) return 0;
  return syllables.length - 2;
}

export function pronounce(
  word: string,
  override?: { syllables?: string | null; stress?: number | null },
): Pronunciation {
  const syllables = override?.syllables ? override.syllables.split("-") : syllabify(word);
  const raw = override?.stress ?? defaultStress(syllables);
  const stress = Math.min(Math.max(raw, 0), Math.max(syllables.length - 1, 0));
  const guide = syllables
    .map((s, idx) => (idx === stress && syllables.length > 1 ? s.toUpperCase() : s))
    .join("-");
  return { syllables, stress, guide };
}
