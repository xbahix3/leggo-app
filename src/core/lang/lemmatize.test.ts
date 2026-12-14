import { describe, expect, it } from 'vitest';
import { getDictionary } from './load';
import { analyse } from './lemmatize';
import { verbForms, nounForms } from './inflect';

const dict = getDictionary();
const lemmaOf = (w: string) => analyse(dict, w).candidates.map((c) => c.lemma.lemma);

describe('lemmatizer', () => {
  it.each([
    ['va', 'andare'],
    ['abitiamo', 'abitare'],
    ['tornò', 'tornare'],
    ['cominciò', 'cominciare'],
    ['spiegò', 'spiegare'],
    ['sentisse', 'sentire'],
    ['puliva', 'pulire'],
    ['costruì', 'costruire'],
    ['sistemando', 'sistemare'],
    ['seduta', 'sedersi'],
    ['strettissime', 'stretto'],
    ['antichi', 'antico'],
    ['valigie', 'valigia'],
    ['uova', 'uovo'],
    ['carciofi', 'carciofo'],
    ['appesi', 'appendere']
  ])('%s → %s', (form, lemma) => {
    expect(lemmaOf(form)).toContain(lemma);
  });

  it('splits elision', () => {
    const a = analyse(dict, "dell'arancia");
    expect(a.parts).toEqual(["dell'", 'arancia']);
    expect(a.candidates[0]!.lemma.lemma).toBe('arancia');
    expect(analyse(dict, "c'è").candidates[0]!.lemma.lemma).toBe('essere');
  });

  it('splits enclitic pronouns', () => {
    const a = analyse(dict, 'mettila');
    expect(a.candidates[0]!.lemma.lemma).toBe('mettere');
    expect(a.parts).toEqual(['metti', 'la']);
    expect(analyse(dict, 'prenderlo').candidates[0]!.lemma.lemma).toBe('prendere');
  });

  it('recognises names, also capitalised', () => {
    expect(lemmaOf('Marco')).toContain('Marco');
    expect(lemmaOf('Venezia')).toContain('Venezia');
  });

  it('does not tag an ordinary word as a name', () => {
    const tags = analyse(dict, 'sera').candidates.map((c) => c.tag);
    expect(tags).not.toContain('name');
    expect(tags.length).toBeGreaterThan(0);
  });

  it('keeps ambiguity visible (sei = six / you are)', () => {
    const l = lemmaOf('sei');
    expect(l).toContain('sei');
    expect(l).toContain('essere');
  });

  it('returns no candidates for unknown words', () => {
    expect(analyse(dict, 'zxqw').candidates).toEqual([]);
  });
});

describe('inflection', () => {
  it('conjugates -are with spelling changes', () => {
    const forms = verbForms('cercare').map((f) => f.form);
    expect(forms).toEqual(expect.arrayContaining(['cerco', 'cerchi', 'cercherò', 'cercando', 'cercato']));
    expect(verbForms('tagliare').map((f) => f.form)).toEqual(expect.arrayContaining(['tagli', 'tagliamo', 'taglierò']));
  });
  it('conjugates -isc- verbs', () => {
    expect(verbForms('finire', true).map((f) => f.form)).toEqual(expect.arrayContaining(['finisco', 'finiamo', 'finiscono', 'finito']));
  });
  it('makes noun plurals', () => {
    expect(nounForms('problema', 'm').map((f) => f.form)).toContain('problemi');
    expect(nounForms('amica', 'f').map((f) => f.form)).toContain('amiche');
    expect(nounForms('caffè', 'm')).toHaveLength(1);
  });
});
