import { adjectiveForms, nounForms, verbForms, type FormInfo } from './inflect';

export type Pos = 'n' | 'adj' | 'v' | 'adv' | 'prep' | 'conj' | 'pron' | 'art' | 'det' | 'num' | 'intj' | 'name' | 'part';

export interface Lemma {
  id: string; // the lemma itself, lower case except names
  lemma: string;
  pos: Pos;
  gender?: 'm' | 'f';
  level: string;
  en: string;
  ar: string;
  /** An Arabic or English bridge note (Ponte). */
  ponte?: string;
  /** Where the entry comes from: Leggo's own dictionary (default) or the Wiktionary pack. */
  source?: 'leggo' | 'wiktionary';
}

export interface Candidate {
  lemma: Lemma;
  tag: string;
}

export interface Dictionary {
  lemmas: Map<string, Lemma>;
  forms: Map<string, Candidate[]>;
  size: number;
}

export const POS_LABEL: Record<Pos, { en: string; ar: string }> = {
  n: { en: 'noun', ar: 'اسم' },
  adj: { en: 'adjective', ar: 'صفة' },
  v: { en: 'verb', ar: 'فعل' },
  adv: { en: 'adverb', ar: 'ظرف' },
  prep: { en: 'preposition', ar: 'حرف جرّ' },
  conj: { en: 'conjunction', ar: 'حرف عطف أو ربط' },
  pron: { en: 'pronoun', ar: 'ضمير' },
  art: { en: 'article', ar: 'أداة تعريف أو تنكير' },
  det: { en: 'determiner', ar: 'محدِّد' },
  num: { en: 'number', ar: 'عدد' },
  intj: { en: 'interjection', ar: 'تعبير' },
  name: { en: 'name', ar: 'اسم علم' },
  part: { en: 'preposition + article', ar: 'حرف جرّ مع أداة تعريف' }
};

/** Parse the pipe-separated dictionary source (see src/content/dict/*.txt). */
export function parseDictionary(sources: string[]): Dictionary {
  const lemmas = new Map<string, Lemma>();
  const forms = new Map<string, Candidate[]>();
  const add = (form: string, lemma: Lemma, tag: string) => {
    const key = form.toLowerCase();
    const list = forms.get(key) ?? [];
    if (!list.some((c) => c.lemma.id === lemma.id && c.tag === tag)) list.push({ lemma, tag });
    forms.set(key, list);
  };

  for (const src of sources) {
    for (const raw of src.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const [lemma = '', pos = '', gender = '', level = '', en = '', ar = '', extra = '', flags = ''] = line.split('|');
      const ponteFlag = flags.startsWith('ponte:') ? flags.slice(6).trim() : undefined;
      const entry: Lemma = {
        id: pos === 'name' ? lemma : lemma.toLowerCase(),
        lemma,
        pos: pos as Pos,
        level,
        en,
        ar,
        ...(gender === 'm' || gender === 'f' ? { gender } : {}),
        ...(ponteFlag ? { ponte: ponteFlag } : {})
      };
      // Keep the first entry for a lemma id; a second one (e.g. "piano" adverb and noun) gets a suffix.
      let id = entry.id;
      let n = 2;
      while (lemmas.has(id)) id = `${entry.id}#${n++}`;
      entry.id = id;
      lemmas.set(id, entry);

      let generated: FormInfo[] = [{ form: lemma, tag: 'base form' }];
      const irregularOnly = flags.split(',').includes('irr');
      if (entry.pos === 'v' && !irregularOnly) generated = verbForms(lemma, flags.split(',').includes('isc'));
      else if (entry.pos === 'n') generated = nounForms(lemma, gender);
      else if (entry.pos === 'adj') generated = adjectiveForms(lemma);
      for (const f of generated) add(f.form, entry, f.tag);
      if (entry.pos === 'v' && irregularOnly) add(lemma, entry, 'infinitive');
      for (const x of extra.split(',').map((s) => s.trim()).filter(Boolean)) add(x, entry, 'listed form');
    }
  }
  return { lemmas, forms, size: lemmas.size };
}
