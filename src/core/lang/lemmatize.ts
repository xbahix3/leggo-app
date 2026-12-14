import type { Candidate, Dictionary } from './dictionary';

/**
 * Maps a surface word to dictionary candidates.
 * Handles elision (dell'acqua, l'ho, un'arancia), enclitic pronouns
 * (mettila, dammelo, prenderlo, sedersi, guardandola) and capitalisation.
 */

export interface Analysis {
  surface: string;
  /** The word part that was looked up (after elision and clitic splitting). */
  key: string;
  candidates: Candidate[];
  /** Parts split off the word, shown in the word sheet ("mettila = metti + la"). */
  parts: string[];
}

const CLITICS = ['glielo', 'gliela', 'glieli', 'gliele', 'gliene', 'mi', 'ti', 'ci', 'vi', 'si', 'lo', 'la', 'li', 'le', 'ne', 'gli', 'me', 'te', 'ce', 've', 'se'];

function normalise(word: string): string {
  return word.replace(/[’`´]/g, "'").toLowerCase();
}

function lookup(dict: Dictionary, form: string): Candidate[] {
  return dict.forms.get(form) ?? [];
}

/** Split up to two enclitics off the end of a verb form. */
function stripClitics(word: string): { stem: string; clitics: string[] }[] {
  const out: { stem: string; clitics: string[] }[] = [];
  for (const c1 of CLITICS) {
    if (!word.endsWith(c1) || word.length <= c1.length + 2) continue;
    const rest = word.slice(0, -c1.length);
    out.push({ stem: rest, clitics: [c1] });
    for (const c2 of CLITICS) {
      if (rest.endsWith(c2) && rest.length > c2.length + 2) out.push({ stem: rest.slice(0, -c2.length), clitics: [c2, c1] });
    }
  }
  return out;
}

/** Candidate base forms for a stem left after removing clitics. */
function cliticStemForms(stem: string, clitics: string[]): string[] {
  const forms = [stem];
  // Infinitives drop their final -e: prender(lo) → prendere, alzar(si) → alzare, sedersi → sedere
  if (/[aei]r$/.test(stem)) forms.push(stem + 'e');
  if (/rr$/.test(stem)) forms.push(stem + 'e'); // porre-type
  // Monosyllabic imperatives double the consonant: dammi → da', fallo → fa'
  const first = clitics[0];
  if (first && stem.length >= 2 && stem.at(-1) === first[0] && stem.at(-2) !== stem.at(-1)) forms.push(stem.slice(0, -1));
  if (first && stem.endsWith(first[0]!) && stem.length > 2) forms.push(stem.slice(0, -1));
  // me/te/ce/se before lo/la/ne: glielo, mettermelo
  return forms;
}

export function analyse(dict: Dictionary, surface: string): Analysis {
  const word = normalise(surface);
  const direct = lookup(dict, word);
  const exact = dict.lemmas.get(surface);
  const nameHit = exact && exact.pos === 'name' && !direct.some((c) => c.lemma === exact) ? [{ lemma: exact, tag: 'name' }] : [];
  if (direct.length || nameHit.length) return { surface, key: word, candidates: [...nameHit, ...direct], parts: [] };

  // Elision: l'acqua → l' + acqua ; dell'arancia ; c'è ; mezz'ora
  const apo = word.indexOf("'");
  if (apo > 0 && apo < word.length - 1) {
    const head = word.slice(0, apo + 1);
    const tail = word.slice(apo + 1);
    const tailAnalysis = analyse(dict, tail);
    const headCands = lookup(dict, head);
    return {
      surface,
      key: tailAnalysis.key,
      candidates: tailAnalysis.candidates.length ? tailAnalysis.candidates : headCands,
      parts: [head, ...(tailAnalysis.parts.length ? tailAnalysis.parts : [tail])]
    };
  }

  // Enclitics on verb forms: mettila, dammelo, prenderlo, sistemandosi
  for (const { stem, clitics } of stripClitics(word)) {
    for (const base of cliticStemForms(stem, clitics)) {
      const cands = lookup(dict, base).filter((c) => c.lemma.pos === 'v');
      if (cands.length) return { surface, key: base, candidates: cands, parts: [stem, ...clitics] };
    }
  }

  // Capitalised word at sentence start that is a name in the dictionary (e.g. "Pepe")
  const cap = surface.charAt(0).toUpperCase() + surface.slice(1).toLowerCase();
  const capHit = dict.lemmas.get(cap);
  if (capHit && capHit.pos === 'name') return { surface, key: cap, candidates: [{ lemma: capHit, tag: 'name' }], parts: [] };

  return { surface, key: word, candidates: [], parts: [] };
}
