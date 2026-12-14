/**
 * Regular Italian inflection, used to build the form → lemma index from the
 * dictionary's lemma list. Irregular forms are listed in the dictionary itself.
 */

export interface FormInfo {
  form: string;
  tag: string; // short human label, e.g. "present, he/she" or "plural"
}

const VOWEL_ACCENT = /[àèéìòù]$/;

function hardStem(stem: string, before: 'e' | 'i'): string {
  // cercare → cerchi, pagare → paghi; cominciare → cominci; mangiare → mangi
  if (/[cg]$/.test(stem)) return stem + 'h';
  if (before === 'i' && /[cg]i$/.test(stem)) return stem.slice(0, -1);
  return stem;
}

export function nounForms(lemma: string, gender: string): FormInfo[] {
  const out: FormInfo[] = [{ form: lemma, tag: 'singular' }];
  if (VOWEL_ACCENT.test(lemma) || /[^aeiou]$/.test(lemma)) return out; // città, bar: invariable
  const stem = lemma.slice(0, -1);
  const last = lemma.slice(-1);
  let plural: string | undefined;
  if (last === 'o') plural = /[cg]$/.test(stem) ? stem + 'hi' : /io$/.test(lemma) ? stem : stem + 'i';
  else if (last === 'a') {
    if (gender === 'm') plural = stem + 'i';
    else if (/[cg]$/.test(stem)) plural = stem + 'he';
    else if (/[cg]ia$/.test(lemma)) plural = /[aeiou][cg]ia$/.test(lemma) ? stem + 'e' : lemma.slice(0, -2) + 'e';
    else plural = stem + 'e';
  } else if (last === 'e') plural = stem + 'i';
  if (plural) out.push({ form: plural, tag: 'plural' });
  return out;
}

export function adjectiveForms(lemma: string): FormInfo[] {
  const stem = lemma.slice(0, -1);
  if (lemma.endsWith('o')) {
    const hard = /[cg]$/.test(stem);
    return [
      { form: lemma, tag: 'masculine singular' },
      { form: stem + 'a', tag: 'feminine singular' },
      { form: hard ? stem + 'hi' : /io$/.test(lemma) ? stem : stem + 'i', tag: 'masculine plural' },
      { form: hard ? stem + 'he' : stem + 'e', tag: 'feminine plural' },
      { form: stem + 'issimo', tag: 'very (superlative)' },
      { form: stem + 'issima', tag: 'very (superlative)' },
      { form: stem + 'issimi', tag: 'very (superlative)' },
      { form: stem + 'issime', tag: 'very (superlative)' }
    ];
  }
  if (lemma.endsWith('e')) {
    return [
      { form: lemma, tag: 'singular' },
      { form: stem + 'i', tag: 'plural' }
    ];
  }
  return [{ form: lemma, tag: 'invariable' }];
}

const PERSONS = ['I', 'you', 'he/she', 'we', 'you (plural)', 'they'];

function table(prefix: string, tense: string, forms: string[]): FormInfo[] {
  return forms.map((f, i) => ({ form: prefix + f, tag: `${tense}, ${PERSONS[i]}` }));
}

/** Regular conjugation of an -are, -ere or -ire verb (reflexive -arsi etc. accepted). */
export function verbForms(infinitive: string, isc = false): FormInfo[] {
  const base = infinitive.replace(/(rsi|si)$/, (m) => (m === 'rsi' ? 're' : 're'));
  const m = /(are|ere|ire)$/.exec(base);
  if (!m) return [{ form: infinitive, tag: 'infinitive' }];
  const cls = m[1]!;
  const s = base.slice(0, -3);
  const out: FormInfo[] = [{ form: base, tag: 'infinitive' }];
  if (base !== infinitive) out.push({ form: infinitive, tag: 'infinitive (reflexive)' });

  if (cls === 'are') {
    // tagli-are → tagli (not taglii); cerc-are → cerchi; cominci-are → comincerò; pag-are → pagherò
    const si = /i$/.test(s) ? s.slice(0, -1) : hardStem(s, 'i');
    const se = /[cg]$/.test(s) ? s + 'h' : /[cg]i$/.test(s) ? s.slice(0, -1) : s;
    out.push(...table(s, 'present', ['o', '', 'a', '', 'ate', 'ano']));
    out.push({ form: si + 'i', tag: 'present, you' }, { form: si + 'iamo', tag: 'present, we' });
    out.push(...table(s, 'imperfect', ['avo', 'avi', 'ava', 'avamo', 'avate', 'avano']));
    out.push(...table(s, 'simple past', ['ai', 'asti', 'ò', 'ammo', 'aste', 'arono']));
    out.push(...table(se, 'future', ['erò', 'erai', 'erà', 'eremo', 'erete', 'eranno']));
    out.push(...table(se, 'conditional', ['erei', 'eresti', 'erebbe', 'eremmo', 'ereste', 'erebbero']));
    out.push(...table(si, 'subjunctive', ['i', 'i', 'i', 'iamo', 'iate', 'ino']));
    out.push(...table(s, 'past subjunctive', ['assi', 'assi', 'asse', 'assimo', 'aste', 'assero']));
    out.push({ form: s + 'a', tag: 'imperative, you' });
    out.push({ form: s + 'ando', tag: 'gerund (-ing)' });
    out.push(...['ato', 'ata', 'ati', 'ate'].map((e) => ({ form: s + e, tag: 'past participle' })));
  } else {
    const v = cls === 'ere' ? 'e' : 'i';
    const pres = isc
      ? [['isco', 'I'], ['isci', 'you'], ['isce', 'he/she'], ['iamo', 'we'], ['ite', 'you (plural)'], ['iscono', 'they']]
      : [['o', 'I'], ['i', 'you'], ['e', 'he/she'], ['iamo', 'we'], [v + 'te', 'you (plural)'], [cls === 'ere' ? 'ono' : 'ono', 'they']];
    for (const [e, p] of pres) out.push({ form: s + e, tag: `present, ${p}` });
    out.push(...table(s, 'imperfect', [v + 'vo', v + 'vi', v + 'va', v + 'vamo', v + 'vate', v + 'vano']));
    if (cls === 'ere') out.push(...table(s, 'simple past', ['ei', 'esti', 'é', 'emmo', 'este', 'erono']), { form: s + 'è', tag: 'simple past, he/she' });
    else out.push(...table(s, 'simple past', ['ii', 'isti', 'ì', 'immo', 'iste', 'irono']));
    out.push(...table(s, 'future', [v + 'rò', v + 'rai', v + 'rà', v + 'remo', v + 'rete', v + 'ranno']));
    out.push(...table(s, 'conditional', [v + 'rei', v + 'resti', v + 'rebbe', v + 'remmo', v + 'reste', v + 'rebbero']));
    const sub = isc ? ['isca', 'isca', 'isca', 'iamo', 'iate', 'iscano'] : ['a', 'a', 'a', 'iamo', 'iate', 'ano'];
    out.push(...table(s, 'subjunctive', sub));
    out.push(...table(s, 'past subjunctive', [v + 'ssi', v + 'ssi', v + 'sse', v + 'ssimo', v + 'ste', v + 'ssero']));
    out.push({ form: s + (isc ? 'isci' : 'i'), tag: 'imperative, you' });
    out.push({ form: s + 'endo', tag: 'gerund (-ing)' });
    const pp = cls === 'ere' ? 'ut' : 'it';
    out.push(...['o', 'a', 'i', 'e'].map((e) => ({ form: s + pp + e, tag: 'past participle' })));
  }
  return out;
}
