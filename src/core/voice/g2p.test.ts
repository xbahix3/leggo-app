import { describe, expect, it } from 'vitest';
import { parseLexicon, textToPhonemes, wordByRules, wordToPhonemes } from './g2p';

// Words outside the shipped list follow eSpeak NG's Italian conventions, so they sound like the
// words around them: stress before the vowel, ː on doubled stops and affricates.
describe('Italian spelling rules', () => {
  it.each([
    ['casa', 'kˈaza'],
    ['mattina', 'matːˈina'],
    ['caffè', 'kaffˈɛ'],
    ['perché', 'perkˈe'],
    ['ciao', 'tʃˈao'],
    ['giorno', 'dʒˈorno'],
    ['chiesa', 'kjˈeza'],
    ['famiglia', 'famˈiʎa'],
    ['gnocchi', 'ɲˈokːɪ'],
    ['pizza', 'pˈitsːa'],
    ['scuola', 'skʊˈola'],
    ['libro', 'lˈibro'],
    ['pasta', 'pˈasta'],
    ['città', 'tʃitːˈa'],
    ['zio', 'dzˈio'],
    ['acqua', 'ˈakːwa'],
    ['terra', 'tˈerɾa']
  ])('%s → %s', (word, ipa) => {
    expect(wordByRules(word)).toBe(ipa);
  });
});

describe('sentences', () => {
  const lex = parseLexicon('il\til\nè\te\nmarco\tmˈarko\namico\tamˈiko\nera\tˌɛra\ntu\ttʊ\n');
  it('reads listed words from the list and keeps the voice’s punctuation', () => {
    expect(textToPhonemes('«Marco, il caffè è pronto!»', lex)).toBe('mˈarko, il kaffˈɛ e prˈonto!');
  });
  it('joins elided words to the next word', () => {
    expect(wordToPhonemes("l'acqua", lex)).toBe('lˈakːwa');
    expect(wordToPhonemes('dell’amico', lex)).toBe('dellamˈiko');
    expect(wordToPhonemes("c'era", lex)).toBe('tʃˈɛra');
  });
  it('stresses a small word before a pause', () => {
    expect(textToPhonemes('Bravo tu.', lex)).toBe('brˈavo tˈu.');
    expect(textToPhonemes('Chi è?', lex)).toBe('kˈi ˈɛ?');
  });
  it('turns dashes into a pause and drops quotation marks', () => {
    expect(textToPhonemes('Marco — il caffè', lex)).toBe('mˈarko, il kaffˈɛ');
  });
});
