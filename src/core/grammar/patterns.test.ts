import { beforeAll, describe, expect, it } from 'vitest';
import builtRaw from '../../../public/packs/dict-it-v1.json';
import { getDictionary } from '../lang/load';
import { mergePack, type DictPack } from '../lang/pack';
import type { Dictionary } from '../lang/dictionary';
import { starterStories } from '../../content/starter';
import { annotate } from './engine';
import { LENSES, PATTERNS } from './patterns';

let dict: Dictionary;
beforeAll(() => {
  dict = getDictionary();
  mergePack(dict, builtRaw as unknown as DictPack);
});

const byId = new Map(PATTERNS.map((p) => [p.id, p]));
function found(id: string, sentence: string): string[] {
  const p = byId.get(id);
  if (!p) throw new Error(`no pattern ${id}`);
  const ws = annotate(dict, sentence);
  return p.find(ws).map((m) => m.map((i) => ws[i]!.text).join(' '));
}

describe('grammar patterns', () => {
  it('have unique ids, both languages and a known lens', () => {
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
    for (const p of PATTERNS) {
      expect(p.en[0] && p.en[1] && p.ar[0] && p.ar[1], p.id).toBeTruthy();
      expect(['A1', 'A2', 'B1', 'B2']).toContain(p.level);
      if (p.lens) expect(LENSES.map((l) => l.id)).toContain(p.lens);
    }
  });

  it.each(PATTERNS.map((p) => [p.id, p.ex] as const))('%s finds its own example', (id, ex) => {
    expect(found(id, ex).length).toBeGreaterThan(0);
  });

  // Matches checked by hand in the starter stories, and the readings that used to be wrong.
  it.each([
    ['past-imperfetto', 'Quando il treno è arrivato a Napoli, Giulia era quasi triste.', 'era'],
    ['past-trapassato', 'La zia Ada era morta in primavera, a novantun anni.', 'era morta'],
    ['imp-clitic', '«Prendi la farina e mettila sul tavolo.', 'mettila'],
    ['v-present-ere', 'Tommaso rompe tre uova, e una cade per terra.', 'rompe'],
    ['v-present-ere', 'Tu prendi il treno.', 'prendi'],
    ['v-essere', 'Tu sei italiana.', 'sei'],
    ['v-si-impersonale', 'Ogni tanto una finestra si accendeva e si sentiva una radio.', 'si sentiva'],
    ['v-stare-per', 'Il treno sta per partire.', 'sta per partire'],
    ['q-words', '«E lui chi è?» chiede Sara.', 'chi'],
    ['rel-chi', 'Chi cerca trova.', 'Chi'],
    ['cong-opinione', 'Per anni ho pensato che mi avessi dimenticata.»', 'pensato che avessi'],
    ['link-quindi', '«Allora è meglio che lei non abbia fretta.»', 'Allora']
  ])('%s finds "%s"', (id, sentence, text) => {
    expect(found(id, sentence)).toContain(text);
  });

  it.each([
    ['v-present-ere', '«Prendi la farina e mettila sul tavolo.'],
    ['v-present-ere', 'Adesso rompi le uova dentro il buco.'],
    ['past-imperfetto', 'La zia Ada era morta in primavera.'],
    ['past-imperfetto', 'Quando sono arrivato, il treno era già partito.'],
    ['v-essere', 'Torno dal lavoro alle sei.'],
    ['v-essere', '«Il treno parte dal binario sei», ha detto l\'impiegato.'],
    ['imp-clitic', 'Lavoro dalle nove alle cinque.'],
    ['rel-chi', '«E lui chi è?» chiede Sara.'],
    ['v-si-impersonale', 'A un certo punto si trovò davanti a un canale senza ponte.'],
    ['link-quindi', 'Non sapeva se fosse giusto leggere una lettera così privata.'],
    ['v-per-inf', 'Il treno sta per partire.']
  ])('%s leaves "%s" alone', (id, sentence) => {
    expect(found(id, sentence)).toEqual([]);
  });

  it('read every starter sentence quickly', () => {
    const sentences = starterStories().flatMap((s) => s.chapters.flatMap((c) => c.paragraphs.flatMap((p) => p.map((x) => x[0]))));
    expect(sentences.length).toBeGreaterThan(100);
    const t0 = performance.now();
    let matches = 0;
    for (const s of sentences) {
      const ws = annotate(dict, s);
      for (const p of PATTERNS) matches += p.find(ws).length;
    }
    const perSentence = (performance.now() - t0) / sentences.length;
    expect(matches).toBeGreaterThan(sentences.length);
    expect(perSentence).toBeLessThan(15);
  });
});

describe('grammarOf', () => {
  it('lists each point once, in reading order, with the words it covers', async () => {
    const { grammarOf, lensStarts } = await import('./index');
    const text = 'Quando sono arrivato, il treno era già partito.';
    const hits = grammarOf(dict, text);
    const ids = hits.map((h) => h.pattern.id);
    expect(new Set(ids.map((id, i) => `${id}:${hits[i]!.starts.join()}`)).size).toBe(hits.length);
    const trap = hits.find((h) => h.pattern.id === 'past-trapassato');
    expect(trap?.words).toEqual(['era', 'partito']);
    expect(hits.map((h) => h.starts[0]!)).toEqual([...hits.map((h) => h.starts[0]!)].sort((a, b) => a - b));
    const past = lensStarts(dict, text, 'past');
    expect(past.has(text.indexOf('era'))).toBe(true);
    expect(past.has(text.indexOf('treno'))).toBe(false);
  });

  it('is quick enough to tint a long chapter', async () => {
    const { lensStarts } = await import('./index');
    const sentences = starterStories().flatMap((s) => s.chapters.flatMap((c) => c.paragraphs.flatMap((p) => p.map((x) => x[0]))));
    const t0 = performance.now();
    for (const s of sentences) lensStarts(dict, s, 'past');
    expect((performance.now() - t0) / sentences.length).toBeLessThan(5);
  });
});
