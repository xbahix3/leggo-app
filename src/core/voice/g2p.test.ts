import { describe, expect, it } from 'vitest';
import { parseLexicon, textToPhonemes, wordByRules, wordToPhonemes } from './g2p';

describe('Italian spelling rules', () => {
  it.each([
    ['casa', 'kˈaːza'],
    ['mattina', 'mattˈiːna'],
    ['caffè', 'kaffˈɛ'],
    ['perché', 'perkˈe'],
    ['ciao', 'tʃˈaːo'],
    ['giorno', 'dʒˈorno'],
    ['chiesa', 'kjˈeːza'],
    ['famiglia', 'famˈiʎʎa'],
    ['gnocchi', 'ɲɲˈokki'],
    ['pizza', 'pˈittsa'],
    ['scuola', 'skwˈoːla'],
    ['libro', 'lˈiːbro'],
    ['pasta', 'pˈasta'],
    ['città', 'tʃittˈa'],
    ['zio', 'dzˈiːo']
  ])('%s → %s', (word, ipa) => {
    expect(wordByRules(word)).toBe(ipa);
  });
});

describe('sentences', () => {
  const lex = parseLexicon('il\til\nè\tɛ\nmarco\tmˈarko\n');
  it('reads listed words from the list and keeps the voice’s punctuation', () => {
    expect(textToPhonemes('«Marco, il caffè è pronto!»', lex)).toBe('mˈarko, il kaffˈɛ ɛ prˈonto!');
  });
  it('joins elided articles to the next word', () => {
    expect(wordToPhonemes("l'acqua", lex)).toBe('lˈakkwa');
    expect(wordToPhonemes('dell’amico', lex)).toBe('dellamˈiːko');
  });
  it('turns dashes into a pause and drops quotation marks', () => {
    expect(textToPhonemes('Marco — il caffè', lex)).toBe('mˈarko, il kaffˈɛ');
  });
});
