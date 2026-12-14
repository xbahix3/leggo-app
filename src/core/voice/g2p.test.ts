import { describe, expect, it } from 'vitest';
import { parseLexicon, textToPhonemes, wordByRules, wordToPhonemes } from './g2p';

// Words outside the shipped list follow eSpeak NG's Italian conventions, so they sound like the
// words around them: stress before the vowel, ː on doubled stops and affricates, a tapped r (ɾ)
// except between vowels, ʲ after an i that keeps its own syllable.
describe('Italian spelling rules', () => {
  it.each([
    ['casa', 'kˈaza'],
    ['mattina', 'matːˈina'],
    ['caffè', 'kaffˈɛ'],
    ['perché', 'peɾkˈe'],
    ['ciao', 'tʃˈao'],
    ['giorno', 'dʒˈoɾno'],
    ['chiesa', 'kjˈeza'],
    ['famiglia', 'famˈiʎa'],
    ['gnocchi', 'ɲˈokːɪ'],
    ['pizza', 'pˈitsːa'],
    ['scuola', 'skʊˈola'],
    ['libro', 'lˈibɾo'],
    ['pasta', 'pˈasta'],
    ['città', 'tʃitːˈa'],
    ['zio', 'dzˈiʲo'],
    ['acqua', 'ˈakːwa'],
    ['terra', 'tˈerɾa'],
    ['sera', 'sˈera'],
    ['causa', 'kˈ⟨aʊ⟩za']
  ])('%s → %s', (word, ipa) => {
    expect(wordByRules(word)).toBe(ipa);
  });
});

describe('sentences', () => {
  const lex = parseLexicon('il\til\nè\te\nmarco\tmˈarko\namico\tamˈiko\nera\tˌɛra\ntu\ttʊ\nla\tla\nfai\tfˈaːi\n');
  it('reads listed words from the list and keeps the voice’s punctuation', () => {
    expect(textToPhonemes('«Marco, il caffè è pronto!»', lex)).toBe('mˈarko, il kaffˈɛ e pɾˈonto!');
  });
  it('joins elided words to the next word', () => {
    expect(wordToPhonemes("l'acqua", lex)).toBe('lˈakːwa');
    expect(wordToPhonemes('dell’amico', lex)).toBe('dellamˈiko');
    expect(wordToPhonemes("c'era", lex)).toBe('tʃˈɛra');
  });
  it('stresses a small word before a pause', () => {
    expect(textToPhonemes('La fai tu.', lex)).toBe('la fˈaːi tˈu.');
    expect(textToPhonemes('Bravo tu, dice.', lex)).toBe('bɾˈavo tʊ, dˈitʃe.');
    expect(textToPhonemes('Chi è?', lex)).toBe('kˈi ˈɛ?');
  });
  it('turns dashes into a pause and drops quotation marks', () => {
    expect(textToPhonemes('Marco — il caffè', lex)).toBe('mˈarko, il kaffˈɛ');
  });
});
