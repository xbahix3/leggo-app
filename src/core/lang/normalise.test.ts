import { describe, expect, it } from 'vitest';
import { normaliseForSpeech, numberToWords, ordinalToWords, romanToNumber } from './normalise';

describe('numberToWords', () => {
  it.each([
    [0, 'zero'],
    [3, 'tre'],
    [16, 'sedici'],
    [21, 'ventuno'],
    [23, 'ventitré'],
    [28, 'ventotto'],
    [100, 'cento'],
    [101, 'centouno'],
    [103, 'centotré'],
    [108, 'centotto'],
    [180, 'centottanta'],
    [999, 'novecentonovantanove'],
    [1000, 'mille'],
    [1003, 'milletré'],
    [1883, 'milleottocentottantatré'],
    [2024, 'duemilaventiquattro'],
    [21000, 'ventunomila'],
    [1000000, 'un milione'],
    [2500000, 'due milioni cinquecentomila']
  ])('%i → %s', (n, w) => expect(numberToWords(n)).toBe(w));
});

describe('ordinals and Roman numerals', () => {
  it.each([
    [1, 'primo'],
    [10, 'decimo'],
    [11, 'undicesimo'],
    [19, 'diciannovesimo'],
    [21, 'ventunesimo'],
    [23, 'ventitreesimo'],
    [26, 'ventiseiesimo'],
    [100, 'centesimo']
  ])('%i → %s', (n, w) => expect(ordinalToWords(n)).toBe(w));
  it('makes feminine ordinals', () => expect(ordinalToWords(2, true)).toBe('seconda'));
  it('reads well-formed Roman numerals only', () => {
    expect(romanToNumber('XIX')).toBe(19);
    expect(romanToNumber('MCMLXXXIV')).toBe(1984);
    expect(romanToNumber('IIII')).toBeNull();
    expect(romanToNumber('CIAO')).toBeNull();
  });
});

describe('normaliseForSpeech', () => {
  it.each([
    ['Sono le 8:30.', 'Sono le otto e trenta.'],
    ['Arrivo alle 17.00 in punto.', 'Arrivo alle diciassette in punto.'],
    ['Nel 1883 Collodi scrisse Pinocchio.', 'Nel milleottocentottantatré Collodi scrisse Pinocchio.'],
    ['Costa 12 €.', 'Costa dodici euro.'],
    ['Il 30% dei posti.', 'Il trenta per cento dei posti.'],
    ['Pesa 3,5 kg.', 'Pesa tre virgola cinque chili.'],
    ['Sono 1.250 persone.', 'Sono milleduecentocinquanta persone.'],
    ['È il 2º piano.', 'È il secondo piano.'],
    ['Nel XIX secolo.', 'Nel diciannovesimo secolo.'],
    ['Luigi XIV era re.', 'Luigi quattordicesimo era re.'],
    ['Il sig. Rossi e la dott.ssa Bianchi.', 'Il signor Rossi e la dottoressa Bianchi.'],
    ['Pane, latte, ecc.', 'Pane, latte, eccetera']
  ])('%s', (text, spoken) => expect(normaliseForSpeech(text)).toBe(spoken));

  it('leaves ordinary text alone', () => {
    const t = '«Buongiorno, Lucia!» dice Marco. I bambini giocano.';
    expect(normaliseForSpeech(t)).toBe(t);
  });

  it('applies the lexicon first, whole words only', () => {
    const lex = [
      { term: 'GPS', spoken: 'gi pi esse' },
      { term: 'ancora', spoken: 'àncora' }
    ];
    expect(normaliseForSpeech('Il GPS non trova l’ancora, ancoraggio.', lex)).toBe('Il gi pi esse non trova l’àncora, ancoraggio.');
  });
});

describe('lexicon store', () => {
  it('lets a book override a global entry', async () => {
    const { useDatabase } = await import('../store/db');
    useDatabase(`lexicon-${Math.random()}`);
    const { lexiconFor, saveLexiconEntry } = await import('./lexicon');
    await saveLexiconEntry('global', 'Lucca', 'Lùcca');
    await saveLexiconEntry('global', 'GPS', 'gi pi esse');
    await saveLexiconEntry('book-1', 'lucca', 'Luccà');
    const lex = await lexiconFor('book-1');
    expect(normaliseForSpeech('Lucca e il GPS', lex)).toBe('Luccà e il gi pi esse');
    expect(normaliseForSpeech('Lucca', await lexiconFor())).toBe('Lùcca');
  });
});
