import type { Candidate, Dictionary, Pos } from '../lang/dictionary';
import { analyse } from '../lang/lemmatize';
import { tokenize } from '../doc/segment';

/** A word of a sentence with everything the dictionary knows about it. */
export interface GTok {
  /** Position among the sentence's words. */
  i: number;
  text: string;
  /** Lower case, straight apostrophes. */
  low: string;
  start: number;
  end: number;
  cands: Candidate[];
  /** Parts split off by elision or clitics ("dell'" + "acqua", "metti" + "la"). */
  parts: string[];
  /** The dictionary form that was looked up ("farlo" → "fare"). */
  key: string;
  /** The whole sentence, for checks on its punctuation. */
  sent: string;
}

/** Short imperatives that double the pronoun's consonant: dimmi, fallo, dammelo. */
const SHORT_IMPERATIVE: Record<string, string> = { di: 'dire', fa: 'fare', da: 'dare', sta: 'stare', va: 'andare' };

/**
 * Readings the dictionary misses but the shape makes clear: a participle of a known verb
 * (svegliata → svegliare) and the short imperatives with a pronoun attached (dimmi → dire).
 */
function verb(dict: Dictionary, inf: string) {
  for (const id of [inf, `${inf}#2`, `${inf}#3`]) {
    const l = dict.lemmas.get(id);
    if (l?.pos === 'v') return l;
  }
  return undefined;
}

function guesses(dict: Dictionary, low: string, cands: Candidate[]): { cands: Candidate[]; parts: string[] } | null {
  const pp = /^(.{3,})(at|it|ut)([oaie])$/.exec(low);
  if (pp && !cands.some((c) => c.tag === 'past participle')) {
    const inf = pp[1]! + (pp[2] === 'at' ? 'are' : pp[2] === 'it' ? 'ire' : 'ere');
    const v = verb(dict, inf);
    if (v) return { cands: [...cands, { lemma: v, tag: 'past participle' }], parts: [] };
  }
  const m = /^(di|fa|da|sta|va)(mm|tt|ll|cc|gli|ss)(i|e|o|a|ene|elo|ela|eli|ele)$/.exec(low);
  if (m && !cands.length) {
    const v = verb(dict, SHORT_IMPERATIVE[m[1]!]!);
    if (v) return { cands: [{ lemma: v, tag: 'imperative, you' }], parts: [m[1]!, m[2]![0] + m[3]!] };
  }
  return null;
}

export type M = (t: GTok) => boolean;
/** Returns each match as the positions of the words it covers. */
export type Finder = (words: GTok[]) => number[][];

export function annotate(dict: Dictionary, sentence: string): GTok[] {
  let i = 0;
  return tokenize(sentence)
    .filter((tk) => tk.isWord)
    .map((tk) => {
      const a = analyse(dict, tk.text);
      const low = tk.text.replace(/[’`´]/g, "'").toLowerCase();
      const g = guesses(dict, low, a.candidates);
      return {
        i: i++,
        text: tk.text,
        low,
        start: tk.start,
        end: tk.end,
        cands: g ? g.cands : a.candidates,
        parts: g && g.parts.length ? g.parts : a.parts.map((p) => p.toLowerCase()),
        key: a.key,
        sent: sentence
      };
    });
}

// ---- word matchers ----

const set = (xs: readonly string[]) => new Set(xs);

/** The word is one of these forms (lower case). */
export function w(...forms: string[]): M {
  const s = set(forms);
  return (t) => s.has(t.low);
}
/** The word starts with one of these elided heads ("l'", "dell'", "c'"). */
export function head(...heads: string[]): M {
  return (t) => heads.some((h) => t.low.startsWith(h) && t.low.length > h.length);
}
/** Some reading of the word has one of these lemmas. */
export function lem(...ids: string[]): M {
  const s = set(ids);
  return (t) => t.cands.some((c) => s.has(c.lemma.id));
}
/** Some reading has a grammar tag matching re. */
export function tag(re: RegExp): M {
  return (t) => t.cands.some((c) => re.test(c.tag));
}
/** Every reading of a verb-like word has a tag matching re (and there is at least one). */
export function onlyTag(re: RegExp): M {
  return (t) => t.cands.length > 0 && t.cands.every((c) => re.test(c.tag));
}
/** A reading with this lemma and a tag matching re. */
export function lemTag(ids: readonly string[] | null, re: RegExp): M {
  const s = ids ? set(ids) : null;
  return (t) => t.cands.some((c) => (!s || s.has(c.lemma.id)) && re.test(c.tag));
}
export function pos(...ps: Pos[]): M {
  return (t) => t.cands.some((c) => ps.includes(c.lemma.pos));
}
/** Every reading is one of these parts of speech. */
export function onlyPos(...ps: Pos[]): M {
  return (t) => t.cands.length > 0 && t.cands.every((c) => ps.includes(c.lemma.pos));
}
export function ends(...endings: string[]): M {
  return (t) => endings.some((e) => t.low.endsWith(e) && t.low.length > e.length + 1);
}
export function re(rx: RegExp): M {
  return (t) => rx.test(t.low);
}
/** An enclitic pronoun is attached ("dammelo", "vederla"). */
export function clitic(...cl: string[]): M {
  const s = set(cl);
  return (t) => t.parts.length > 1 && t.cands.some((c) => c.lemma.pos === 'v') && t.parts.slice(1).some((p) => s.has(p));
}
export function capital(): M {
  return (t) => /^\p{Lu}/u.test(t.text);
}
export const any: M = () => true;
export const and = (...ms: M[]): M => (t) => ms.every((m) => m(t));
export const or = (...ms: M[]): M => (t) => ms.some((m) => m(t));
export const not = (m: M): M => (t) => !m(t);

// ---- sentence finders ----

/** Each word that matches. */
export function one(m: M): Finder {
  return (ws) => ws.filter(m).map((t) => [t.i]);
}

export type Step = M | { opt: M } | { skip: M; max: number };

/**
 * Words in a row. A step can be optional ({ opt }) or can skip up to max words that match
 * ({ skip, max }), e.g. adverbs between an auxiliary and its participle.
 */
export function seq(...steps: Step[]): Finder {
  return (ws) => {
    const out: number[][] = [];
    const go = (at: number, k: number, acc: number[]): number[] | null => {
      if (k === steps.length) return acc;
      const st = steps[k]!;
      if (typeof st === 'function') {
        const t = ws[at];
        return t && st(t) ? go(at + 1, k + 1, [...acc, at]) : null;
      }
      if ('opt' in st) {
        const t = ws[at];
        if (t && st.opt(t)) {
          const r = go(at + 1, k + 1, [...acc, at]);
          if (r) return r;
        }
        return go(at, k + 1, acc);
      }
      let n = 0;
      let p = at;
      for (;;) {
        const r = go(p, k + 1, acc);
        if (r) return r;
        const t = ws[p];
        if (!t || n >= st.max || !st.skip(t)) return null;
        n++;
        p++;
      }
    };
    for (let s = 0; s < ws.length; s++) {
      const r = go(s, 0, []);
      if (r && r.length) out.push(r);
    }
    return out;
  };
}

/** a, then b within max words, with no word in between matching stop. */
export function near(a: M, b: M, max: number, stop?: M): Finder {
  return (ws) => {
    const out: number[][] = [];
    for (const t of ws) {
      if (!a(t)) continue;
      for (let j = t.i + 1; j <= Math.min(ws.length - 1, t.i + max); j++) {
        const u = ws[j]!;
        if (b(u)) {
          out.push([t.i, j]);
          break;
        }
        if (stop && stop(u)) break;
      }
    }
    return out;
  };
}

/** Matches of f, kept only when keep() agrees (to rule out a known false reading). */
export function when(f: Finder, keep: (m: number[], ws: GTok[]) => boolean): Finder {
  return (ws) => f(ws).filter((m) => keep(m, ws));
}

/** Matches of any finder. */
export function either(...fs: Finder[]): Finder {
  return (ws) => fs.flatMap((f) => f(ws));
}

/** Matches of f, unless the sentence also matches g at an overlapping word. */
export function unless(f: Finder, g: Finder): Finder {
  return (ws) => {
    const blocked = new Set(g(ws).flat());
    return f(ws).filter((m) => !m.some((i) => blocked.has(i)));
  };
}
