import { describe, expect, it } from 'vitest';
import { parseDictionary } from './dictionary';
import { analyse } from './lemmatize';
import { applyArabic, mergePack, type DictPack } from './pack';
import { getDictionary } from './load';
import builtRaw from '../../../public/packs/dict-it-v1.json';
import arabic from '../../content/dict/ar-common.txt?raw';

const pack: DictPack = {
  format: 'leggo-dict-pack',
  version: 1,
  sources: [],
  tags: ['base form', 'plural', 'present, he/she', 'infinitive'],
  lemmas: [
    ['casa', 'n', 'f', 'house, home'],
    ['scrivania', 'n', 'f', 'desk'],
    ['sbadigliare', 'v', '', 'to yawn']
  ],
  forms: { casa: [[0, 0]], case: [[0, 1]], scrivania: [[1, 0]], scrivanie: [[1, 1]], sbadiglia: [[2, 2]], sbadigliare: [[2, 3]] }
};

describe('dictionary pack', () => {
  it('adds new words and keeps Leggo’s own entries', () => {
    const dict = parseDictionary(['casa|n|f|A1|house, home|بيت||']);
    const added = mergePack(dict, pack);
    expect(added).toBe(2);
    const casa = analyse(dict, 'case').candidates;
    expect(casa).toHaveLength(1);
    expect(casa[0]!.lemma.ar).toBe('بيت');
    const desk = analyse(dict, 'scrivanie').candidates[0]!;
    expect(desk.lemma.en).toBe('desk');
    expect(desk.lemma.source).toBe('wiktionary');
    expect(desk.tag).toBe('plural');
    expect(analyse(dict, 'sbadiglia').candidates[0]!.lemma.lemma).toBe('sbadigliare');
  });

  it('refuses a pack in an unknown format', () => {
    const dict = parseDictionary([]);
    expect(() => mergePack(dict, { ...pack, version: 2 })).toThrow();
  });
});

describe('the built pack', () => {
  it('loads, adds Arabic, and answers words outside the starter dictionary', () => {
    const built = builtRaw as unknown as DictPack;
    const dict = parseDictionary([]);
    for (const [k, v] of getDictionary().lemmas) dict.lemmas.set(k, { ...v });
    for (const [k, v] of getDictionary().forms) dict.forms.set(k, [...v]);
    expect(mergePack(dict, built)).toBeGreaterThan(10000);
    const lines = arabic.split('\n').filter((l) => l && !l.startsWith('#')).length;
    expect(applyArabic(dict, arabic)).toBe(lines);
    const p = analyse(dict, 'pericolo').candidates[0]!;
    expect(p.lemma.en).toMatch(/danger/);
    expect(p.lemma.ar).toBe('خطر');
    expect(analyse(dict, 'attraversò').candidates[0]!.lemma.lemma).toBe('attraversare');
    // Leggo's own entry still comes first for a word it has.
    expect(analyse(dict, 'abita').candidates[0]!.lemma.ar).toBe('سكن');
  });
});
