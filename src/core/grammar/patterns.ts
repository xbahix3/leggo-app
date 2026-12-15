import { and, any, either, ends, head, lem, lemTag, near, not, one, onlyPos, or, pos, re, seq, tag, unless, w, when, type Finder, type GTok, type M } from './engine';
import {
  ADJ, ADV_MID, ANY_SUBJ, ART, AVERE_COND, AVERE_FUT, AVERE_IMPF, AVERE_PRES, AVERE_SUBJ, CITIES, CLITICS, COND, COUNTRIES, DAYS, DEF_ART,
  ESSERE_COND, ESSERE_FUT, ESSERE_IMPF, ESSERE_PRES, ESSERE_SUBJ, FAMILY, FINITE, FINITE_ONLY, FUTURE_GUESS, FUTURE_IRR, GERUND, HOUR, IMPF_IRR, INF, MONTHS, NOUN, NOUNISH, NUM,
  PAST_SUBJ, POSS, PP, PP_AVERE, PP_ESSERE, PP_OTHER, PREP_ART, REMOTO_IRR, STARE, TIME_UNIT, VERB, avere, exclaim, isCity, isCountry, person,
  question
} from './words';

export type GrammarLevel = 'A1' | 'A2' | 'B1' | 'B2';
export type LensId = 'past' | 'future' | 'congiuntivo' | 'imperative' | 'pronouns' | 'prepositions' | 'linkers';

export interface Pattern {
  id: string;
  /** The Italian name a teacher would use. */
  it: string;
  level: GrammarLevel;
  lens?: LensId;
  /** Title and a short explanation. */
  en: [string, string];
  ar: [string, string];
  find: Finder;
  /** A sentence the pattern must find (checked by the tests). */
  ex: string;
}

export const LENSES: { id: LensId; en: string; ar: string }[] = [
  { id: 'past', en: 'Past tenses', ar: 'أزمنة الماضي' },
  { id: 'future', en: 'Future and conditional', ar: 'المستقبل والشرطيّ' },
  { id: 'congiuntivo', en: 'Congiuntivo', ar: 'صيغة الاحتمال (congiuntivo)' },
  { id: 'imperative', en: 'Commands', ar: 'الأمر' },
  { id: 'pronouns', en: 'Pronouns', ar: 'الضمائر' },
  { id: 'prepositions', en: 'Prepositions', ar: 'حروف الجرّ' },
  { id: 'linkers', en: 'Linking words', ar: 'أدوات الربط' }
];

// ---- small helpers ----

const prev = (m: number[], ws: GTok[], k = 1) => ws[m[0]! - k];
const notAfter = (bad: M) => (m: number[], ws: GTok[]) => {
  const p = prev(m, ws);
  return !p || !bad(p);
};
const q: M = (t) => question(t);
/** Nothing but punctuation between the word and the start of its clause. */
const clauseStart = (m: number[], ws: GTok[]) => {
  const t = ws[m[0]!]!;
  const p = prev(m, ws);
  return !p || /[,;:«"“(—-]/.test(t.sent.slice(p.end, t.start));
};
/** A tu form that is also a command and opens its clause or carries a pronoun: Prendi la farina, mettila. */
const tuCommand: M = (t) =>
  t.cands.some((c) => /^imperative/.test(c.tag)) &&
  t.cands.every((c) => !/^present/.test(c.tag) || /you$/.test(c.tag)) &&
  !question(t) &&
  !/\btu\s+(non\s+)?\S+$/i.test(t.sent.slice(0, t.end));
/** Sei the number: alle sei, binario sei, sei anni. */
const seiIsSix = (m: number[], ws: GTok[]) => {
  const p = ws[m[0]! - 1];
  const n = ws[m[0]! + 1];
  return (!!p && (w('alle', 'le', 'dalle', 'delle', 'tra', 'fra', 'binario', 'ore', 'e', 'per', 'di', 'a', 'da')(p) || NUM(p))) || (!!n && (w('ore', 'anni', 'mesi', 'giorni', 'settimane', 'persone', 'volte', 'minuti', 'euro', 'e')(n)));
};
const notQ: M = (t) => !question(t);
const v = (...ids: string[]): M => (t) => t.cands.some((c) => c.lemma.pos === 'v' && ids.includes(c.lemma.id));
const FUT: M = or(and(VERB, tag(/^future/)), w(...FUTURE_IRR), FUTURE_GUESS);
const PRES: M = and(VERB, tag(/^present/));
const IMPF: M = or(and(VERB, tag(/^imperfect/)), w(...IMPF_IRR));
const ALL_AVERE = w(...AVERE_PRES, ...AVERE_IMPF, ...AVERE_FUT, ...AVERE_COND, ...AVERE_SUBJ, 'avere', 'aver', 'avendo', "l'ho", "l'ha", "l'hanno");
const ALL_ESSERE = w(...ESSERE_PRES, ...ESSERE_IMPF, ...ESSERE_FUT, ...ESSERE_COND, ...ESSERE_SUBJ, 'fosse', 'fossero', 'essere', 'esser', 'fu', 'furono');
const REFL = w('mi', 'ti', 'si', 'ci', 'vi');
const skipAdv = { skip: ADV_MID, max: 2 };

/** A "che" that opens a clause, then a verb within three words with the reading wanted. */
function cheThen(trigger: M, verb: M, gap = 4): Finder {
  return (ws) => {
    const out: number[][] = [];
    for (const t of ws) {
      if (!trigger(t)) continue;
      for (let j = t.i + 1; j <= Math.min(ws.length - 1, t.i + gap); j++) {
        if (ws[j]!.low !== 'che') continue;
        for (let k = j + 1; k <= Math.min(ws.length - 1, j + 4); k++) {
          if (verb(ws[k]!)) {
            out.push([t.i, j, k]);
            break;
          }
        }
        break;
      }
    }
    return out;
  };
}

/** Two parts anywhere in a sentence, a before b. */
function both(a: M, b: M, max = 12): Finder {
  return near(a, b, max);
}

export const PATTERNS: Pattern[] = [
  // ======== Articles, nouns and adjectives ========
  {
    id: 'art-lo', it: 'lo, gli, uno', level: 'A1',
    en: ['Lo and gli before s + consonant, z, gn, ps', 'Masculine words that start with s + consonant, z, gn, ps or y take lo (plural gli) and uno instead of il and un.'],
    ar: ['lo وgli قبل s مع ساكن وz وgn وps', 'الكلمات المذكّرة التي تبدأ بـ s يليها حرف ساكن، أو بـ z أو gn أو ps، تأخذ lo (وجمعها gli) وuno بدلًا من il وun.'],
    find: seq(w('lo', 'gli', 'uno', 'dello', 'allo', 'nello', 'dallo', 'sullo', 'degli', 'agli', 'negli', 'dagli', 'sugli', 'quello', 'quegli', 'bello', 'begli'), and(or(NOUN, ADJ), re(/^(s[bcdfgklmnpqrstvz]|z|gn|ps|pn|x|y)/))),
    ex: 'Lo studente ha uno zaino rosso.'
  },
  {
    id: 'art-gli-vowel', it: 'gli + vocale', level: 'A1',
    en: ['Gli before a vowel', 'Masculine plural words that start with a vowel take gli: gli amici, gli occhi.'],
    ar: ['gli قبل حرف علّة', 'الجمع المذكّر الذي يبدأ بحرف علّة يأخذ gli: gli amici، gli occhi.'],
    find: seq(w('gli', 'degli', 'agli', 'negli', 'dagli', 'sugli'), and(NOUN, re(/^[aeiouhàèéìòù]/))),
    ex: 'Gli amici di Marco arrivano stasera.'
  },
  {
    id: 'art-elision', it: "l'", level: 'A1',
    en: ["L' before a vowel", "Lo and la lose their vowel before a word that starts with a vowel: l'acqua, l'amico."],
    ar: ["الـ 'l قبل حرف علّة", "تُحذف حركة lo وla قبل كلمة تبدأ بحرف علّة، فتصير 'l: l'acqua، l'amico."],
    find: one(and(head("l'"), NOUN)),
    ex: "L'acqua è fredda."
  },
  {
    id: 'art-un-apostrophe', it: "un'", level: 'A1',
    en: ["Un' before a feminine vowel", "Una becomes un' before a feminine word that starts with a vowel: un'amica. A masculine word takes un with no apostrophe: un amico."],
    ar: ["'un قبل المؤنّث المبدوء بحرف علّة", "تصير una إلى 'un قبل كلمة مؤنّثة تبدأ بحرف علّة: un'amica. أمّا المذكّر فيأخذ un بلا فاصلة علويّة: un amico."],
    find: one(and(head("un'"), NOUN)),
    ex: "Ho un'amica a Milano."
  },
  {
    id: 'art-partitive', it: 'articolo partitivo', level: 'A2',
    en: ['Del, della, dei: "some"', 'After a verb like comprare or volere, di + the article means "some": del pane, delle mele.'],
    ar: ['del وdella وdei بمعنى «بعض»', 'بعد أفعال مثل comprare وvolere يدلّ di مع أداة التعريف على «بعض» أو «شيء من»: del pane، delle mele.'],
    find: seq(v('comprare', 'prendere', 'mangiare', 'bere', 'volere', 'avere', 'portare', 'aggiungere', 'mettere', 'cercare', 'vendere', 'trovare', 'cucinare', 'ordinare', 'vedere', 'conoscere', 'incontrare', 'servire', 'offrire', 'chiedere'), { skip: ADV_MID, max: 1 }, w(...PREP_ART.di, "dell'"), NOUNISH),
    ex: 'Compro del pane e delle mele.'
  },
  {
    id: 'noun-plural-irregular', it: 'plurali irregolari', level: 'A2',
    en: ['An irregular plural', 'Some nouns change in the plural: uovo → uova, mano → mani, uomo → uomini, braccio → braccia.'],
    ar: ['جمع شاذّ', 'بعض الأسماء تتغيّر في الجمع على غير القاعدة: uovo ← uova، mano ← mani، uomo ← uomini، braccio ← braccia.'],
    find: one(w('uova', 'uomini', 'mani', 'braccia', 'dita', 'ginocchia', 'labbra', 'ossa', 'lenzuola', 'paia', 'centinaia', 'migliaia', 'dèi', 'mogli', 'buoi')),
    ex: 'La nonna rompe due uova.'
  },
  {
    id: 'noun-invariable', it: 'nomi invariabili', level: 'A2',
    en: ['A noun that does not change in the plural', 'Nouns that end in a stressed vowel or a consonant stay the same: la città → le città, il film → i film.'],
    ar: ['اسم لا يتغيّر في الجمع', 'الأسماء المنتهية بحرف علّة مشدّد النبر أو بحرف ساكن تبقى كما هي: la città ← le città، il film ← i film.'],
    find: seq(w('i', 'le', 'gli', 'due', 'tre', 'molte', 'molti', 'tante', 'tanti', 'queste', 'questi', 'quelle', 'quei', 'delle', 'dei', 'nelle', 'nei', 'alle', 'ai', 'tutte', 'tutti', 'poche', 'pochi'), { skip: ADJ, max: 1 }, w('città', 'caffè', 'università', 'bar', 'film', 'foto', 'auto', 'moto', 'radio', 'crisi', 'tè', 'computer', 'sport', 'menu', 'bici', 'virtù', 'novità', 'attività', 'età', 'verità', 'difficoltà', 'possibilità', 'specialità', 'tram', 'gas')),
    ex: 'Ho visitato molte città italiane.'
  },
  {
    id: 'noun-masc-a', it: 'nomi maschili in -a', level: 'A2',
    en: ['A masculine noun ending in -a', 'Problema, sistema, programma, tema and clima end in -a but are masculine: il problema, i problemi.'],
    ar: ['اسم مذكّر ينتهي بـ ‎-a', 'الكلمات problema وsistema وprogramma وtema وclima تنتهي بـ ‎-a لكنّها مذكّرة: il problema، i problemi.'],
    find: seq(w('il', 'un', 'questo', 'quel', 'quello', 'del', 'al', 'nel', 'dal', 'sul', 'i', 'dei', 'questi', 'quei', 'nessun', 'qualche', 'grande', 'grandi', 'piccolo', 'vero', 'nuovo', 'mio', 'tuo', 'suo', 'nostro', 'primo', 'ultimo', 'unico', 'altro', 'altri', 'molti', 'tanti', 'pochi', 'due', 'tre', 'gran'), w('problema', 'problemi', 'sistema', 'sistemi', 'programma', 'programmi', 'tema', 'temi', 'clima', 'pianeta', 'pianeti', 'poeta', 'poeti', 'dramma', 'drammi', 'panorama', 'diploma', 'schema', 'telegramma', 'dilemma', 'pigiama', 'papa')),
    ex: 'Non è un problema.'
  },
  {
    id: 'noun-fem-o', it: 'nomi femminili in -o', level: 'A2',
    en: ['A feminine noun ending in -o', 'Mano, radio, foto, moto and auto end in -o but are feminine: la mano, una foto.'],
    ar: ['اسم مؤنّث ينتهي بـ ‎-o', 'الكلمات mano وradio وfoto وmoto وauto تنتهي بـ ‎-o لكنّها مؤنّثة: la mano، una foto.'],
    find: seq(w('la', 'una', 'questa', 'quella', 'sua', 'mia', 'tua', 'nostra', 'alla', 'nella', 'della', 'sulla', 'dalla', 'bella', 'vecchia', 'nuova', 'prima', 'ultima', 'altra'), w('mano', 'radio', 'foto', 'moto', 'auto', 'bici', 'metro')),
    ex: 'Mi dai la mano?'
  },
  {
    id: 'adj-bel-quel', it: 'bel, quel, buon, gran', level: 'A2',
    en: ['Bello, quello, buono and grande before a noun', 'Before a noun these adjectives change like the article: un bel giorno, quei ragazzi, un buon caffè, un gran lavoro.'],
    ar: ['bello وquello وbuono وgrande قبل الاسم', 'تتغيّر هذه الصفات قبل الاسم كما تتغيّر أداة التعريف: un bel giorno، quei ragazzi، un buon caffè، un gran lavoro.'],
    find: seq(or(w('bel', 'bei', 'begli', 'quel', 'quei', 'quegli', 'buon', 'gran'), head("bell'", "quell'", "sant'")), any),
    ex: 'Che bel giorno!'
  },
  {
    id: 'adj-molto-agree', it: 'molto, tanto, poco, troppo', level: 'A2',
    en: ['Molto as "many" agrees with its noun', 'Before a noun, molto, tanto, poco and troppo agree like adjectives: molti amici, poca acqua. Before an adjective they never change: molto belle.'],
    ar: ['molto بمعنى «كثير» تطابق الاسم', 'قبل الاسم تطابق molto وtanto وpoco وtroppo الاسمَ كالصفة: molti amici، poca acqua. أمّا قبل الصفة فلا تتغيّر: molto belle.'],
    find: seq(w('molti', 'molte', 'molta', 'tanti', 'tante', 'tanta', 'pochi', 'poche', 'poca', 'troppi', 'troppe', 'troppa'), { skip: ADJ, max: 1 }, NOUN),
    ex: 'Marco ha molti amici.'
  },
  {
    id: 'det-tutto', it: 'tutto il, tutti i', level: 'A2',
    en: ['Tutto + the article', 'Tutto agrees and keeps the article after it: tutto il giorno (all day), tutti i giorni (every day).'],
    ar: ['tutto مع أداة التعريف', 'تطابق tutto الاسمَ وتبقى أداة التعريف بعدها: tutto il giorno (طوال اليوم)، tutti i giorni (كلّ يوم).'],
    find: seq(w('tutto', 'tutta', 'tutti', 'tutte'), or(w(...DEF_ART, 'questo', 'questa', 'questi', 'queste'), head("l'"))),
    ex: 'Lavora tutti i giorni.'
  },
  {
    id: 'det-ogni', it: 'ogni', level: 'A1',
    en: ['Ogni + a singular noun', 'Ogni means "every" and is always followed by a singular noun: ogni mattina, ogni giorno.'],
    ar: ['ogni مع اسم مفرد', 'تعني ogni «كلّ» ويأتي بعدها دائمًا اسم مفرد: ogni mattina، ogni giorno.'],
    find: seq(w('ogni'), { skip: ADJ, max: 1 }, NOUN),
    ex: 'Ogni mattina va al bar.'
  },
  {
    id: 'det-qualche', it: 'qualche', level: 'A2',
    en: ['Qualche + a singular noun', 'Qualche means "some, a few" but takes a singular noun: qualche giorno, qualche amico.'],
    ar: ['qualche مع اسم مفرد', 'تعني qualche «بعض» أو «عدد قليل من»، لكنّها تأخذ اسمًا مفردًا: qualche giorno، qualche amico.'],
    find: seq(w('qualche'), { skip: ADJ, max: 1 }, NOUN),
    ex: 'Resto qualche giorno a Roma.'
  },
  {
    id: 'poss-article', it: 'possessivi', level: 'A1',
    en: ['A possessive with the article', 'Possessives usually come with the article and agree with the thing owned, not the owner: la sua casa (his or her house).'],
    ar: ['صفة الملكيّة مع أداة التعريف', 'تأتي صفة الملكيّة عادةً مع أداة التعريف، وتطابق الشيء المملوك لا المالك: la sua casa (بيته أو بيتها).'],
    find: seq(or(w(...DEF_ART, ...PREP_ART.a, ...PREP_ART.di, ...PREP_ART.da, ...PREP_ART.in, ...PREP_ART.su)), w(...POSS)),
    ex: 'Questa è la mia casa.'
  },
  {
    id: 'poss-family', it: 'possessivi con la famiglia', level: 'A2',
    en: ['No article with a family member', 'With one family member in the singular, the possessive has no article: mia madre, suo fratello. With loro or a plural it does: i miei fratelli.'],
    ar: ['لا أداة تعريف مع فرد من العائلة', 'مع فرد واحد من العائلة بصيغة المفرد لا تُستعمل أداة التعريف قبل صفة الملكيّة: mia madre، suo fratello. وتُستعمل مع loro ومع الجمع: i miei fratelli.'],
    find: when(seq(w('mio', 'mia', 'tuo', 'tua', 'suo', 'sua', 'nostro', 'nostra', 'vostro', 'vostra'), w(...FAMILY)), notAfter(or(w(...DEF_ART, 'un', 'una'), w(...PREP_ART.a, ...PREP_ART.di, ...PREP_ART.da, ...PREP_ART.in, ...PREP_ART.su)))),
    ex: 'Mia madre abita a Napoli.'
  },
  {
    id: 'poss-loro', it: 'loro (possessivo)', level: 'A2',
    en: ['Loro as "their"', 'Loro means "their" and never changes, and it always keeps the article: il loro figlio, le loro case.'],
    ar: ['loro بمعنى «ـهم»', 'تعني loro «ـهم» للملكيّة، ولا تتغيّر أبدًا، وتبقى معها أداة التعريف دائمًا: il loro figlio، le loro case.'],
    find: seq(w(...DEF_ART, ...PREP_ART.a, ...PREP_ART.di, ...PREP_ART.da, ...PREP_ART.in, ...PREP_ART.su), w('loro'), or(NOUN, ADJ)),
    ex: 'Il loro figlio studia a Bologna.'
  },
  {
    id: 'poss-indefinite', it: 'un mio amico', level: 'B1',
    en: ['"A friend of mine"', 'Un or una + a possessive means "one of my …": un mio amico (a friend of mine).'],
    ar: ['«أحد أصدقائي»', 'un أو una مع صفة الملكيّة تعني «أحدُ …»: un mio amico (صديقٌ لي، أحد أصدقائي).'],
    find: seq(w('un', 'una', 'uno'), w(...POSS), NOUN),
    ex: 'Un mio amico lavora qui.'
  },
  {
    id: 'adv-mente', it: 'avverbi in -mente', level: 'A2',
    en: ['An adverb made with -mente', 'Add -mente to the feminine adjective to make an adverb: lenta → lentamente (slowly). Adjectives in -le and -re drop the -e: facilmente.'],
    ar: ['ظرف مصوغ بـ ‎-mente', 'تُضاف ‎-mente إلى الصفة المؤنّثة لصوغ الظرف: lenta ← lentamente (ببطء). والصفات المنتهية بـ ‎-le و‎-re تحذف ‎-e: facilmente.'],
    find: one(and(ends('mente'), re(/^.{4,}mente$/), not(w('clemente', 'demente', 'veemente', 'sementi', 'giumente')))),
    ex: 'Il treno parte lentamente.'
  },
  {
    id: 'adj-issimo', it: 'superlativo assoluto', level: 'A2',
    en: ['-issimo: "very"', 'The ending -issimo makes an adjective mean "very": bellissimo (very beautiful), buonissima.'],
    ar: ['‎-issimo بمعنى «جدًّا»', 'تُضاف النهاية ‎-issimo إلى الصفة فتعني «جدًّا»: bellissimo (جميل جدًّا)، buonissima.'],
    find: one(or(tag(/superlative/), and(ends('issimo', 'issima', 'issimi', 'issime'), (t) => t.low.length >= 9 && (t.cands.length === 0 || t.cands.some((c) => c.lemma.pos === 'adj'))), w('moltissimo', 'moltissima', 'moltissimi', 'moltissime', 'pochissimo', 'tantissimo', 'tantissimi'))),
    ex: 'La torta è buonissima.'
  },
  {
    id: 'comp-piu-di', it: 'comparativo', level: 'A2',
    en: ['Più … di: "more … than"', 'Più (more) or meno (less) + adjective, then di before a noun or name and che before most other words: più alto di Marco.'],
    ar: ['più … di: «أكثر … من»', 'più (أكثر) أو meno (أقلّ) مع الصفة، ثمّ di قبل الاسم أو العَلَم، وche قبل أغلب الكلمات الأخرى: più alto di Marco.'],
    find: seq(w('più', 'meno'), or(ADJ, pos('adv')), or(w(...PREP_ART.di, 'di', 'che', 'del'), head("dell'", "d'"))),
    ex: 'Roma è più grande di Firenze.'
  },
  {
    id: 'comp-superlative', it: 'superlativo relativo', level: 'A2',
    en: ['Il più …: "the most …"', 'The article + più + adjective means "the most": la più bella, il ragazzo più alto della classe.'],
    ar: ['il più …: «الأكثر …»', 'أداة التعريف مع più ثمّ الصفة تعني «الأكثر» أو «الأفعل»: la più bella، il ragazzo più alto della classe.'],
    find: unless(seq(or(w(...DEF_ART), head("l'")), { skip: NOUN, max: 1 }, w('più', 'meno'), ADJ), seq(w('più', 'meno'), any, w('di', 'che'))),
    ex: 'È la più bella città del mondo.'
  },
  {
    id: 'comp-irregular', it: 'migliore, meglio', level: 'A2',
    en: ['Migliore and meglio', 'Migliore (better) is the adjective, from buono; meglio (better) is the adverb, from bene. Peggiore and peggio work the same way.'],
    ar: ['migliore وmeglio', 'migliore (أفضل) صفة مأخوذة من buono، وmeglio (أفضل، على نحو أحسن) ظرف مأخوذ من bene. وكذلك peggiore وpeggio (أسوأ).'],
    find: one(w('migliore', 'migliori', 'meglio', 'peggiore', 'peggiori', 'peggio', 'ottimo', 'ottima', 'pessimo', 'pessima', 'maggiore', 'minore')),
    ex: 'Oggi sto meglio.'
  },
  {
    id: 'comp-come', it: 'comparativo di uguaglianza', level: 'B1',
    en: ['Come and quanto: "as … as"', '(Così) … come and (tanto) … quanto compare two equal things: è alto come suo padre.'],
    ar: ['come وquanto: «مثل»', 'تُستعمل (così) … come و(tanto) … quanto للمساواة بين شيئين: è alto come suo padre (طويلٌ مثل أبيه).'],
    find: either(seq(onlyPos('adj'), w('come', 'quanto')), near(w('così'), w('come'), 3), near(w('tanto', 'tanta', 'tanti', 'tante'), w('quanto', 'quanta', 'quanti', 'quante'), 3)),
    ex: 'Marco è alto come suo padre.'
  },
  {
    id: 'days-every', it: 'il lunedì', level: 'A2',
    en: ['Il lunedì: "on Mondays"', 'With the article, a day means every week: il lunedì (on Mondays). Without it, it means this one: lunedì (on Monday).'],
    ar: ['il lunedì: «كلّ اثنين»', 'إذا جاء اليوم مع أداة التعريف دلّ على التكرار كلّ أسبوع: il lunedì (أيّام الاثنين). ومن دونها يدلّ على يوم بعينه: lunedì (يوم الاثنين القادم).'],
    find: seq(w('il', 'la'), w(...DAYS)),
    ex: 'Il sabato andiamo al mercato.'
  },
  {
    id: 'date', it: 'le date', level: 'A1',
    en: ['A date', 'Dates use il + the number + the month, with no capital: il 3 maggio. The first of the month is il primo.'],
    ar: ['التاريخ', 'يُكتب التاريخ بـ il ثمّ العدد ثمّ الشهر بلا حرف كبير: il 3 maggio. واليوم الأوّل من الشهر il primo.'],
    find: seq(or(w('il', 'dal', 'al', 'del', 'nel'), head("l'", "dall'", "all'", "dell'")), or(NUM, w('primo')), w(...MONTHS)),
    ex: 'Parto il 3 maggio.'
  },

  // ======== Prepositions ========
  {
    id: 'prep-a-art', it: 'a + articolo', level: 'A1', lens: 'prepositions',
    en: ['A + the article', 'A joins the article: a + il = al, a + la = alla, a + i = ai, a + le = alle.'],
    ar: ['a مع أداة التعريف', 'يندمج حرف الجرّ a مع أداة التعريف: a + il = al، a + la = alla، a + i = ai، a + le = alle.'],
    find: one(or(w(...PREP_ART.a), head("all'"))),
    ex: 'Ogni mattina va al bar.'
  },
  {
    id: 'prep-di-art', it: 'di + articolo', level: 'A1', lens: 'prepositions',
    en: ['Di + the article', 'Di joins the article: di + il = del, di + la = della, di + i = dei. It shows whose or what kind: la casa del nonno.'],
    ar: ['di مع أداة التعريف', 'يندمج di مع أداة التعريف: di + il = del، di + la = della، di + i = dei. ويدلّ على الملكيّة أو النوع: la casa del nonno (بيت الجدّ).'],
    find: one(or(w(...PREP_ART.di), head("dell'"))),
    ex: 'La casa del nonno è grande.'
  },
  {
    id: 'prep-da-art', it: 'da + articolo', level: 'A1', lens: 'prepositions',
    en: ['Da + the article', 'Da joins the article: da + il = dal, da + la = dalla. It means "from", or "at someone\'s place": dal medico.'],
    ar: ['da مع أداة التعريف', 'يندمج da مع أداة التعريف: da + il = dal، da + la = dalla. ويعني «من» أو «عند»: dal medico (عند الطبيب).'],
    find: one(or(w(...PREP_ART.da), head("dall'"))),
    ex: 'Torno dal lavoro alle sei.'
  },
  {
    id: 'prep-in-art', it: 'in + articolo', level: 'A1', lens: 'prepositions',
    en: ['In + the article', 'In joins the article: in + il = nel, in + la = nella, in + i = nei.'],
    ar: ['in مع أداة التعريف', 'يندمج in مع أداة التعريف: in + il = nel، in + la = nella، in + i = nei.'],
    find: one(or(w(...PREP_ART.in), head("nell'"))),
    ex: 'Il libro è nella borsa.'
  },
  {
    id: 'prep-su-art', it: 'su + articolo', level: 'A1', lens: 'prepositions',
    en: ['Su + the article', 'Su (on) joins the article: su + il = sul, su + la = sulla.'],
    ar: ['su مع أداة التعريف', 'يندمج su (على) مع أداة التعريف: su + il = sul، su + la = sulla.'],
    find: one(or(w(...PREP_ART.su), head("sull'"))),
    ex: 'Il gatto dorme sul divano.'
  },
  {
    id: 'prep-a-city', it: 'a + città', level: 'A1', lens: 'prepositions',
    en: ['A with a city', 'Use a with cities, for both "in" and "to": abito a Roma, vado a Milano.'],
    ar: ['a مع المدن', 'يُستعمل a مع المدن بمعنى «في» و«إلى» معًا: abito a Roma (أسكن في روما)، vado a Milano (أذهب إلى ميلانو).'],
    find: seq(w('a'), isCity),
    ex: 'Marco abita a Roma.'
  },
  {
    id: 'prep-in-country', it: 'in + paese', level: 'A1', lens: 'prepositions',
    en: ['In with a country or region', 'Use in with countries and regions, for both "in" and "to": vivo in Italia, vado in Sicilia.'],
    ar: ['in مع البلدان والأقاليم', 'يُستعمل in مع البلدان والأقاليم بمعنى «في» و«إلى»: vivo in Italia، vado in Sicilia.'],
    find: seq(w('in'), isCountry),
    ex: 'Vivo in Italia da due anni.'
  },
  {
    id: 'prep-transport', it: 'in treno, a piedi', level: 'A1', lens: 'prepositions',
    en: ['How you travel', 'Use in with a vehicle and no article: in treno, in macchina, in bici. On foot is a piedi.'],
    ar: ['وسيلة التنقّل', 'يُستعمل in مع وسيلة النقل بلا أداة تعريف: in treno، in macchina، in bici. وسيرًا على الأقدام: a piedi.'],
    find: either(seq(w('in'), w('treno', 'macchina', 'auto', 'autobus', 'bici', 'bicicletta', 'aereo', 'nave', 'taxi', 'metro', 'metropolitana', 'moto', 'barca', 'tram', 'traghetto', 'gondola')), seq(w('a'), w('piedi', 'cavallo'))),
    ex: 'Vado a Napoli in treno.'
  },
  {
    id: 'prep-da-person', it: 'da + persona', level: 'A2', lens: 'prepositions',
    en: ['Da: "at someone\'s place"', 'Da before a person means at or to their place: vado da Marco, sono dal medico.'],
    ar: ['da بمعنى «عند»', 'إذا جاء da قبل شخص دلّ على «عند» أو «إلى بيت»: vado da Marco (أذهب إلى بيت ماركو)، sono dal medico (أنا عند الطبيب).'],
    find: seq(v('andare', 'venire', 'tornare', 'passare', 'restare', 'stare', 'essere', 'mangiare', 'dormire', 'correre', 'arrivare'), { skip: ADV_MID, max: 1 }, w('da', ...PREP_ART.da), daPerson()),
    ex: 'Stasera vado da Marco.'
  },
  {
    id: 'prep-da-since', it: 'da + tempo', level: 'A2', lens: 'prepositions',
    en: ['Da: "for" or "since"', 'With the present tense, da tells how long something has been going on: abito qui da tre anni (I have lived here for three years).'],
    ar: ['da بمعنى «منذ»', 'مع المضارع يدلّ da على مدّة شيء ما زال مستمرًّا: abito qui da tre anni (أسكن هنا منذ ثلاث سنوات).'],
    find: either(seq(w('da'), { opt: or(NUM, w('molti', 'molte', 'pochi', 'poche', 'tanti', 'tante', 'qualche', 'alcuni', 'alcune', 'diversi', 'diverse')) }, w(...TIME_UNIT.filter((u) => u !== 'ora'))), seq(w('da'), w('ieri', 'stamattina', 'sempre', 'allora', 'quando', 'poco', 'stanotte')), seq(w('dal', "dall'", 'dalla'), w(...MONTHS, '2020', '2021', '2022', '2023', '2024', '2025', '2026'))),
    ex: 'Abito qui da tre anni.'
  },
  {
    id: 'prep-da-as', it: 'da bambino', level: 'B1', lens: 'prepositions',
    en: ['Da: "as" a stage of life', 'Da bambino means "as a child, when I was a child". It usually comes with the imperfect.'],
    ar: ['da بمعنى «في صغري»', 'da bambino تعني «حين كنتُ طفلًا». وتأتي غالبًا مع الماضي الاستمراريّ (imperfetto).'],
    find: seq(w('da'), w('bambino', 'bambina', 'bambini', 'piccolo', 'piccola', 'piccoli', 'giovane', 'giovani', 'ragazzo', 'ragazza', 'ragazzi', 'grande', 'studente', 'studentessa', 'anziano')),
    ex: 'Da bambino abitavo in Sicilia.'
  },
  {
    id: 'time-fa', it: 'fa', level: 'A2', lens: 'prepositions',
    en: ['Fa: "ago"', 'Fa comes after the length of time: tre anni fa (three years ago), poco fa (a little while ago).'],
    ar: ['fa بمعنى «قبل»', 'تأتي fa بعد المدّة الزمنيّة: tre anni fa (قبل ثلاث سنوات)، poco fa (قبل قليل).'],
    find: seq(or(w(...TIME_UNIT, 'poco', 'tanto', 'molto'), re(/^un'ora$/)), w('fa')),
    ex: 'Sono arrivato tre giorni fa.'
  },
  {
    id: 'time-tra', it: 'tra, fra + tempo', level: 'A2', lens: 'prepositions',
    en: ['Tra or fra: "in" (time from now)', 'Tra and fra mean the same. With a time they say when, counted from now: tra dieci minuti (in ten minutes).'],
    ar: ['tra أو fra بمعنى «بعد»', 'tra وfra بمعنى واحد، ومع الزمن تدلّان على «بعد» مدّة من الآن: tra dieci minuti (بعد عشر دقائق).'],
    find: either(seq(w('tra', 'fra'), { opt: or(NUM, w('qualche', 'pochi', 'poche', 'alcuni', 'alcune')) }, w(...TIME_UNIT.filter((u) => u !== 'tempo' && u !== 'ora'))), seq(w('tra', 'fra'), or(w('poco'), re(/^un'ora$/)))),
    ex: 'Il treno parte tra dieci minuti.'
  },
  {
    id: 'time-alle', it: "alle + ora", level: 'A1', lens: 'prepositions',
    en: ['Alle: "at" a time', 'Times use alle + the hour: alle otto (at eight). One o\'clock is all\'una; noon is a mezzogiorno.'],
    ar: ['alle مع الساعة', 'تُذكر الساعة بـ alle ثمّ العدد: alle otto (في الثامنة). والساعة الواحدة all\'una، والظهر a mezzogiorno.'],
    find: either(seq(w('alle', 'dalle', 'verso', 'prima', 'dopo'), { opt: w('le') }, HOUR), one(w("all'una", "dall'una")), seq(w('a'), w('mezzogiorno', 'mezzanotte'))),
    ex: 'Il negozio apre alle nove.'
  },
  {
    id: 'time-sono-le', it: 'Che ore sono?', level: 'A1', lens: 'prepositions',
    en: ['Telling the time', 'Sono le + the hour gives the time: sono le tre. With one, noon and midnight use è: è l\'una, è mezzogiorno.'],
    ar: ['قول الساعة', 'تُقال الساعة بـ sono le ثمّ العدد: sono le tre (إنّها الثالثة). ومع الواحدة والظهر ومنتصف الليل تُستعمل è: è l\'una، è mezzogiorno.'],
    find: either(seq(w('sono', 'erano', 'saranno'), w('le'), HOUR), seq(w('è', 'era', 'sarà'), w("l'una", 'mezzogiorno', 'mezzanotte')), seq(w('che'), w('ore', 'ora'), w('sono', 'è'))),
    ex: 'Sono le tre e mezza.'
  },
  {
    id: 'time-da-a', it: 'da … a', level: 'A2', lens: 'prepositions',
    en: ['From … to', 'Da … a gives a span of time or place: dalle nove alle cinque, dal lunedì al venerdì, da Roma a Napoli.'],
    ar: ['من … إلى', 'تدلّ da … a على المدى في الزمان أو المكان: dalle nove alle cinque (من التاسعة إلى الخامسة)، dal lunedì al venerdì، da Roma a Napoli.'],
    find: either(seq(w('dalle', "dall'una"), HOUR, { skip: any, max: 2 }, w('alle', "all'una")), seq(w('dalle'), HOUR, w('alle'), HOUR), seq(w('dal'), w(...DAYS), w('al'), w(...DAYS)), seq(w('da'), isCity, w('a'), isCity)),
    ex: 'Lavoro dalle nove alle cinque.'
  },
  {
    id: 'pron-stressed', it: 'pronomi tonici', level: 'A2', lens: 'pronouns',
    en: ['Me, te, lui after a preposition', 'After a preposition, use me, te, lui, lei, noi, voi, loro: con me, per te, a lui.'],
    ar: ['me وte وlui بعد حرف الجرّ', 'بعد حرف الجرّ تُستعمل الضمائر me وte وlui وlei وnoi وvoi وloro: con me (معي)، per te (لك)، a lui (له).'],
    find: seq(w('a', 'per', 'con', 'di', 'da', 'su', 'senza', 'tra', 'fra', 'secondo', 'verso', 'dopo', 'come', 'contro', 'davanti', 'dietro', 'sopra', 'sotto', 'insieme'), { opt: w('a', 'di') }, w('me', 'te', 'lui', 'lei', 'noi', 'voi', 'loro', 'sé')),
    ex: 'Vieni con me?'
  },

  // ======== Pronouns ========
  {
    id: 'pron-direct', it: 'pronomi diretti', level: 'A2', lens: 'pronouns',
    en: ['Lo, la, li, le before the verb', 'Lo (him, it), la (her, it), li and le (them) come before a conjugated verb: lo vedo (I see him). Before a vowel or h, lo and la become l\': l\'ho visto.'],
    ar: ['lo وla وli وle قبل الفعل', 'ضمائر المفعول به lo (هو) وla (هي) وli وle (هم/هنّ) تأتي قبل الفعل المصرَّف: lo vedo (أراه). وقبل حرف العلّة أو h تصير \'l: l\'ho visto (رأيتُه).'],
    find: either(seq(w('lo', 'la', 'li'), { opt: w('non') }, FINITE_ONLY), one(w("l'ho", "l'hai", "l'ha", "l'abbiamo", "l'avete", "l'hanno", "l'avevo", "l'aveva"))),
    ex: 'Il caffè? Lo prendo amaro.'
  },
  {
    id: 'pron-indirect', it: 'pronomi indiretti', level: 'A2', lens: 'pronouns',
    en: ['Gli: "to him, to them"', 'Gli means "to him" (and, in speech, "to them"); le means "to her". They come before the verb: gli scrivo (I write to him).'],
    ar: ['gli بمعنى «له، لهم»', 'gli تعني «له» (وفي الكلام «لهم» أيضًا)، وle تعني «لها». وتأتي قبل الفعل: gli scrivo (أكتب له).'],
    find: seq(w('gli'), { opt: w('ne') }, and(FINITE_ONLY, not(v('piacere', 'mancare', 'servire', 'bastare', 'sembrare', 'interessare', 'dispiacere')))),
    ex: 'Gli scrivo una lettera.'
  },
  {
    id: 'pron-object-mi', it: 'mi, ti, ci, vi', level: 'A2', lens: 'pronouns',
    en: ['Mi, ti, ci, vi: "me, to me"', 'Before the verb, mi means "me" or "to me", ti "you", ci "us", vi "you all": mi chiama (he calls me), ti dico (I tell you).'],
    ar: ['mi وti وci وvi بمعنى «ـني، لي»', 'قبل الفعل تعني mi «ـني» أو «لي»، وti «ـك»، وci «ـنا»، وvi «ـكم»: mi chiama (يناديني)، ti dico (أقول لك).'],
    find: either(
      seq(w('mi'), and(FINITE, not(person('I')), not(v('piacere', 'mancare', 'servire', 'bastare', 'sembrare', 'interessare', 'dispiacere', 'chiamare')))),
      seq(w('ti'), and(FINITE, not(person('you')), not(v('piacere', 'mancare', 'servire', 'bastare', 'sembrare', 'interessare', 'dispiacere'))))
    ),
    ex: 'Marco mi guarda e sorride.'
  },
  {
    id: 'pron-combined', it: 'pronomi combinati', level: 'B1', lens: 'pronouns',
    en: ['Two pronouns together', 'When two pronouns meet, mi, ti, ci, vi, si become me, te, ce, ve, se, and gli and le become glie-: me lo dai, glielo dico.'],
    ar: ['ضميران معًا', 'إذا اجتمع ضميران صارت mi وti وci وvi وsi إلى me وte وce وve وse، وصارت gli وle إلى glie-: me lo dai (تعطيني إيّاه)، glielo dico (أقوله له).'],
    find: either(seq(w('me', 'te', 'ce', 've', 'se'), w('lo', 'la', 'li', 'le', 'ne'), { opt: w('non') }, or(pos('v'), w(...AVERE_PRES, ...ESSERE_PRES))), one(w('glielo', 'gliela', 'glieli', 'gliele', 'gliene', "gliel'ho", "gliel'ha")), one(and(VERB, (t) => t.parts.length > 2))),
    ex: 'Me lo dai, per favore?'
  },
  {
    id: 'pron-ne', it: 'ne', level: 'B1', lens: 'pronouns',
    en: ['Ne: "of it, of them"', 'Ne stands for a quantity or for di + something: ne ho due (I have two of them), ne parliamo (we talk about it).'],
    ar: ['ne بمعنى «منه، منها، عنه»', 'تحلّ ne محلّ كمّيّة أو محلّ di مع اسم: ne ho due (لديّ اثنان منها)، ne parliamo (نتحدّث عنه).'],
    find: either(seq(w('ne'), or(VERB, w(...AVERE_PRES, ...ESSERE_PRES))), one(re(/^n'(ho|ha|hai|hanno|è)$/))),
    ex: 'Quante mele vuoi? Ne voglio due.'
  },
  {
    id: 'pron-ci-place', it: 'ci (luogo)', level: 'A2', lens: 'pronouns',
    en: ['Ci: "there"', 'Ci can stand for a place already named: a Roma? Ci vado domani (I am going there tomorrow).'],
    ar: ['ci بمعنى «هناك»', 'قد تحلّ ci محلّ مكان سبق ذكره: a Roma? Ci vado domani (سأذهب إلى هناك غدًا).'],
    find: seq(w('ci'), v('andare', 'venire', 'tornare', 'abitare', 'vivere', 'arrivare', 'entrare', 'passare', 'restare', 'rimanere', 'stare', 'lavorare', 'ritornare')),
    ex: 'Roma? Ci vado domani.'
  },
  {
    id: 'pron-enclitic', it: 'pronomi attaccati', level: 'A2', lens: 'pronouns',
    en: ['A pronoun joined to the verb', 'With an infinitive or a gerund, the pronoun is joined to the end: vederla (to see her), guardandolo (looking at him). The infinitive drops its final -e.'],
    ar: ['ضمير متّصل بآخر الفعل', 'مع المصدر وصيغة الاستمرار يتّصل الضمير بآخر الفعل: vederla (أن يراها)، guardandolo (وهو ينظر إليه). ويُحذف حرف ‎-e الأخير من المصدر.'],
    find: one(and(or(INF, GERUND), (t) => t.parts.length > 1)),
    ex: 'Voglio vederla domani.'
  },
  {
    id: 'pron-reflexive', it: 'verbi riflessivi', level: 'A1', lens: 'pronouns',
    en: ['A reflexive verb', 'Mi, ti, si, ci, vi show that the action comes back to the subject: mi chiamo (my name is, literally "I call myself"), si sveglia (she wakes up).'],
    ar: ['فعل انعكاسيّ', 'الضمائر mi وti وsi وci وvi تدلّ على أنّ الفعل يعود على فاعله: mi chiamo (اسمي، وحرفيًّا «أسمّي نفسي»)، si sveglia (تستيقظ).'],
    find: either(
      seq(w('mi'), { opt: w('non') }, and(FINITE, person('I'))),
      seq(w('ti'), and(FINITE, person('you'))),
      seq(w('vi'), and(FINITE, person('you (plural)'))),
      seq(w('si', 'ci'), and(FINITE, (t) => t.cands.some((c) => /si$/.test(c.lemma.id) || REFLEXIVE.has(c.lemma.id))))
    ),
    ex: 'Mi chiamo Marco.'
  },
  {
    id: 'pron-reflexive-body', it: 'riflessivo con parti del corpo', level: 'A2', lens: 'pronouns',
    en: ['Mi lavo le mani: no possessive', 'With the body and clothes, Italian uses a reflexive verb and the article, not a possessive: mi lavo le mani (I wash my hands).'],
    ar: ['mi lavo le mani بلا صفة ملكيّة', 'مع أعضاء الجسم والملابس تستعمل الإيطاليّة فعلًا انعكاسيًّا مع أداة التعريف لا صفة الملكيّة: mi lavo le mani (أغسل يديّ).'],
    find: seq(REFL, VERB, w('i', 'le', 'la', 'il', 'gli'), w('mani', 'capelli', 'denti', 'faccia', 'viso', 'occhi', 'piedi', 'braccia', 'testa', 'scarpe', 'giacca', 'cappotto', 'cappello', 'guanti', 'naso', 'gambe', 'occhiali', 'vestito')),
    ex: 'Prima di mangiare mi lavo le mani.'
  },
  {
    id: 'pron-andarsene', it: 'andarsene', level: 'B1', lens: 'pronouns',
    en: ['Me ne vado: "I\'m leaving"', 'Andarsene means "to go away, to leave". The two pronouns change with the person: me ne vado, se ne va, ce ne andiamo.'],
    ar: ['me ne vado: «سأرحل»', 'andarsene تعني «يرحل، يغادر». ويتغيّر الضميران بحسب الفاعل: me ne vado (أرحل)، se ne va (يرحل)، ce ne andiamo (نرحل).'],
    find: either(seq(w('me', 'te', 'se', 'ce', 've'), w('ne'), or(lem('andare'), w('è', 'sono', 'siamo', 'sei', 'siete'))), seq(w('se', 'me', 'te', 'ce', 've'), re(/^n'(è|era)$/), PP)),
    ex: 'È tardi, me ne vado.'
  },
  {
    id: 'pron-ecco', it: 'ecco', level: 'A1', lens: 'pronouns',
    en: ['Ecco: "here is"', 'Ecco points to something: ecco il treno (here is the train). A pronoun joins its end: eccolo (here it is), eccomi (here I am).'],
    ar: ['ecco بمعنى «ها هو»', 'تُشير ecco إلى شيء حاضر: ecco il treno (ها هو القطار). ويتّصل بها الضمير: eccolo (ها هو)، eccomi (ها أنا ذا).'],
    find: one(or(w('ecco'), re(/^ecco(mi|ti|lo|la|li|le|ci|vi|ne|celo|vela|telo|tela)$/))),
    ex: 'Ecco il treno per Napoli.'
  },
  {
    id: 'pron-pp-agreement', it: 'accordo del participio', level: 'B1', lens: 'pronouns',
    en: ['L\'ho vista: the participle agrees', 'After lo, la, li, le, the participle agrees with the pronoun: l\'ho vista (I saw her), li ho comprati.'],
    ar: ['l\'ho vista: مطابقة اسم المفعول', 'بعد lo وla وli وle يطابق اسمُ المفعول الضميرَ في الجنس والعدد: l\'ho vista (رأيتُها)، li ho comprati (اشتريتُها).'],
    find: either(seq(w("l'ho", "l'hai", "l'ha", "l'abbiamo", "l'avete", "l'hanno", "l'avevo", "l'aveva"), skipAdv, and(PP, re(/a$/))), seq(w('la'), avere(AVERE_PRES, AVERE_IMPF), skipAdv, and(PP, re(/a$/))), seq(w('li', 'le'), avere(AVERE_PRES, AVERE_IMPF), skipAdv, and(PP, re(/[ie]$/)))),
    ex: "Ho cercato Anna e l'ho vista al bar."
  },
  {
    id: 'pron-lei-formal', it: 'Lei (formale)', level: 'A1', lens: 'pronouns',
    en: ['Lei: the polite "you"', 'To be polite with an adult you don\'t know, Italian uses Lei with the he/she form of the verb: Lei è di qui? (Are you from here?)'],
    ar: ['Lei: «حضرتك»', 'للتأدّب مع شخص بالغ لا تعرفه تُستعمل Lei مع صيغة الغائب من الفعل: Lei è di qui? (هل حضرتك من هنا؟).'],
    find: either(one((t) => t.text === 'Lei' && t.i > 0), seq(w('lei'), w('è', 'ha', 'vuole', 'può', 'sa', 'parla', 'abita', 'viene', 'prende'), any)),
    ex: 'Scusi, Lei è di qui?'
  },
  {
    id: 'pron-farcela', it: 'farcela', level: 'B1', lens: 'pronouns',
    en: ['Ce la faccio: "I can manage"', 'Farcela means "to manage, to make it": ce la faccio (I can do it), non ce la faccio più (I can\'t take it any more).'],
    ar: ['ce la faccio: «أستطيع»', 'farcela تعني «يتمكّن من الأمر، ينجح فيه»: ce la faccio (أستطيع)، non ce la faccio più (لم أعد أحتمل).'],
    find: seq(w('ce'), w('la'), or(lem('fare'), w(...AVERE_PRES))),
    ex: 'È difficile, ma ce la faccio.'
  },
  {
    id: 'rel-che', it: 'che (relativo)', level: 'A2', lens: 'linkers',
    en: ['Che: "who, which, that"', 'After a noun, che joins a description of it: il libro che leggo (the book that I\'m reading). It never changes.'],
    ar: ['che بمعنى «الذي، التي»', 'بعد الاسم تربط che وصفًا له: il libro che leggo (الكتاب الذي أقرؤه). ولا تتغيّر أبدًا.'],
    find: seq(onlyPos('n'), w('che'), or(VERB, CLITICS, w('non', ...AVERE_PRES, ...ESSERE_PRES), pos('pron'), ART)),
    ex: 'Il libro che leggo è bellissimo.'
  },
  {
    id: 'rel-cui', it: 'cui', level: 'B1', lens: 'linkers',
    en: ['Cui after a preposition', 'After a preposition, "which" or "whom" is cui: la città in cui vivo (the city I live in), l\'amico con cui parlo.'],
    ar: ['cui بعد حرف الجرّ', 'بعد حرف الجرّ يُستعمل cui بمعنى «الذي، التي»: la città in cui vivo (المدينة التي أعيش فيها)، l\'amico con cui parlo (الصديق الذي أتحدّث معه).'],
    find: seq(w('a', 'di', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra'), w('cui')),
    ex: 'È la città in cui sono nato.'
  },
  {
    id: 'rel-quale', it: 'il quale', level: 'B1', lens: 'linkers',
    en: ['Il quale, la quale', 'Il quale (la quale, i quali, le quali) is a more formal "who, which". It agrees with the noun it refers to.'],
    ar: ['il quale وla quale', 'il quale (la quale، i quali، le quali) صيغة أكثر رسميّة بمعنى «الذي، التي»، وتطابق الاسم الذي تعود إليه.'],
    find: when(seq(or(w(...DEF_ART, ...PREP_ART.a, ...PREP_ART.di, ...PREP_ART.da, ...PREP_ART.in, ...PREP_ART.su), head("all'", "dell'")), w('quale', 'quali')), (m, ws) => !question(ws[m[0]!]!)),
    ex: 'Ho parlato con il medico, il quale mi ha dato una medicina.'
  },
  {
    id: 'rel-quello-che', it: 'quello che, ciò che', level: 'B1', lens: 'linkers',
    en: ['Quello che: "what"', 'Quello che and ciò che mean "what, the thing that": non capisco quello che dici (I don\'t understand what you\'re saying).'],
    ar: ['quello che بمعنى «ما»', 'quello che وciò che بمعنى «ما، الشيء الذي»: non capisco quello che dici (لا أفهم ما تقوله).'],
    find: seq(w('quello', 'ciò', 'quel', 'tutto'), { opt: w('quello') }, w('che')),
    ex: 'Non capisco quello che dici.'
  },
  {
    id: 'rel-chi', it: 'chi = colui che', level: 'B1', lens: 'linkers',
    en: ['Chi: "whoever, the person who"', 'Outside a question, chi means "whoever" and takes a singular verb: chi cerca trova (whoever seeks, finds).'],
    ar: ['chi بمعنى «مَن»', 'في غير السؤال تعني chi «مَن» أو «كلّ من»، ويأتي بعدها الفعل مفردًا: chi cerca trova (مَن طلب وجد).'],
    find: one(and(w('chi'), notQ)),
    ex: 'Chi cerca trova.'
  },

  // ======== Present tense and common verbs ========
  {
    id: 'v-present-are', it: 'presente, verbi in -are', level: 'A1',
    en: ['Present tense, -are verb', 'Regular -are verbs: parlo, parli, parla, parliamo, parlate, parlano. Italian often leaves out the subject because the ending shows it.'],
    ar: ['المضارع، أفعال ‎-are', 'تصريف الأفعال المنتظمة المنتهية بـ ‎-are: parlo، parli، parla، parliamo، parlate، parlano. وكثيرًا ما يُحذف الفاعل لأنّ النهاية تدلّ عليه.'],
    find: one(and(onlyPos('v'), (t) => t.cands.every((c) => /^(present|imperative)/.test(c.tag) && /are$/.test(c.lemma.id)) && t.cands.some((c) => /^present/.test(c.tag)))),
    ex: 'Marco abita a Roma.'
  },
  {
    id: 'v-present-ere', it: 'presente, verbi in -ere', level: 'A1',
    en: ['Present tense, -ere verb', 'Regular -ere verbs: prendo, prendi, prende, prendiamo, prendete, prendono.'],
    ar: ['المضارع، أفعال ‎-ere', 'تصريف الأفعال المنتظمة المنتهية بـ ‎-ere: prendo، prendi، prende، prendiamo، prendete، prendono.'],
    find: one(and(onlyPos('v'), (t) => t.cands.every((c) => /^(present|imperative|subjunctive)/.test(c.tag) && /ere$/.test(c.lemma.id)) && t.cands.some((c) => /^present/.test(c.tag)) && !tuCommand(t))),
    ex: 'Prende un cappuccino.'
  },
  {
    id: 'v-present-ire', it: 'presente, verbi in -ire', level: 'A1',
    en: ['Present tense, -ire verb', 'Some -ire verbs go like dormire: dormo, dormi, dorme. Others add -isc-: capisco, capisci, capisce, capiamo, capite, capiscono.'],
    ar: ['المضارع، أفعال ‎-ire', 'بعض أفعال ‎-ire تُصرَّف مثل dormire: dormo، dormi، dorme. وبعضها تُزاد فيه ‎-isc-: capisco، capisci، capisce، capiamo، capite، capiscono.'],
    find: one(and(onlyPos('v'), (t) => t.cands.every((c) => /^(present|imperative|subjunctive)/.test(c.tag) && /ire$/.test(c.lemma.id)) && t.cands.some((c) => /^present/.test(c.tag)) && !tuCommand(t))),
    ex: 'Non capisco la domanda.'
  },
  {
    id: 'v-essere', it: 'essere', level: 'A1',
    en: ['Essere: "to be"', 'Essere is irregular: sono, sei, è, siamo, siete, sono. È (with an accent) means "is"; e (no accent) means "and".'],
    ar: ['essere: «يكون»', 'الفعل essere شاذّ التصريف: sono، sei، è، siamo، siete، sono. وè بعلامة النبر تعني «يكون/هو»، أمّا e بلا علامة فتعني «و».'],
    find: unless(when(one(w(...ESSERE_PRES)), (m, ws) => !(ws[m[0]!]!.low === 'sei' && seiIsSix(m, ws))), either(seq(w(...ESSERE_PRES), skipAdv, PP), seq(w('ci'), w('sono')), seq(w('sono'), w('le')))),
    ex: 'Il caffè è buono.'
  },
  {
    id: 'v-avere', it: 'avere', level: 'A1',
    en: ['Avere: "to have"', 'Avere is irregular: ho, hai, ha, abbiamo, avete, hanno. The h is never pronounced.'],
    ar: ['avere: «يملك»', 'الفعل avere شاذّ التصريف: ho، hai، ha، abbiamo، avete، hanno. ولا يُنطق حرف h أبدًا.'],
    find: unless(one(w(...AVERE_PRES)), seq(w(...AVERE_PRES), skipAdv, PP)),
    ex: 'Marco ha un gatto.'
  },
  {
    id: 'v-ce', it: "c'è, ci sono", level: 'A1',
    en: ["C'è and ci sono: \"there is, there are\"", "C'è goes with one thing, ci sono with more than one: c'è un bar, ci sono due bar. In the past: c'era, c'erano."],
    ar: ["c'è وci sono: «يوجد، توجد»", "تُستعمل c'è مع المفرد وci sono مع الجمع: c'è un bar (يوجد مقهى)، ci sono due bar (يوجد مقهيان). وفي الماضي: c'era، c'erano."],
    find: either(one(w("c'è", "c'era", "c'erano", "c'erа")), unless(seq(w('ci'), w('sono', 'saranno', 'sarà', 'sarebbe', 'siano', 'fosse', 'fossero')), seq(w('ci'), w('sono', 'siamo'), PP))),
    ex: "Sotto casa c'è un bar."
  },
  {
    id: 'v-piacere', it: 'piacere', level: 'A1',
    en: ['Mi piace: "I like"', 'Piacere works backwards: the thing liked is the subject. Mi piace il caffè (literally "coffee pleases me"); with a plural, mi piacciono.'],
    ar: ['mi piace: «يعجبني»', 'يُستعمل piacere كما في العربيّة «أعجبني»: الشيء المحبوب هو الفاعل. mi piace il caffè (تعجبني القهوة)، ومع الجمع mi piacciono.'],
    find: seq(or(w('mi', 'ti', 'gli', 'le', 'ci', 'vi', 'non'), aPerson()), { skip: w('non', 'molto', 'proprio', 'tanto', 'più', 'mai', 'è', 'sono', 'era'), max: 2 }, w('piace', 'piacciono', 'piaceva', 'piacevano', 'piacerebbe', 'piacerebbero', 'piacerà', 'piacque', 'piaciuto', 'piaciuta', 'piaciuti', 'piaciute')),
    ex: 'Mi piace il caffè amaro.'
  },
  {
    id: 'v-piacere-like', it: 'verbi come piacere', level: 'A2',
    en: ['Verbs like piacere', 'Mancare, servire, bastare and sembrare work like piacere: mi manca casa (I miss home), mi serve una penna (I need a pen).'],
    ar: ['أفعال مثل piacere', 'الأفعال mancare وservire وbastare وsembrare تعمل مثل piacere: mi manca casa (أشتاق إلى البيت)، mi serve una penna (أحتاج إلى قلم).'],
    find: seq(w('mi', 'ti', 'gli', 'le', 'ci', 'vi'), { opt: w('non') }, w('manca', 'mancano', 'mancava', 'mancavano', 'mancherà', 'mancherebbe', 'serve', 'servono', 'serviva', 'basta', 'bastano', 'bastava', 'sembra', 'sembrava', 'interessa', 'interessano', 'dispiace', 'dispiaceva', 'conviene', 'tocca')),
    ex: 'Mi manca la mia famiglia.'
  },
  {
    id: 'v-avere-idioms', it: 'avere fame, avere sonno', level: 'A1',
    en: ['Avere for feelings', 'Italian "has" hunger, thirst, cold and fear: ho fame (I\'m hungry), ho freddo (I\'m cold), ho paura (I\'m afraid).'],
    ar: ['avere للتعبير عن الأحوال', 'تقول الإيطاليّة «لديّ جوع» بدلًا من «أنا جائع»: ho fame (أنا جائع)، ho freddo (أشعر بالبرد)، ho paura (أنا خائف).'],
    find: seq(ALL_AVERE, { skip: w('molta', 'molto', 'tanta', 'tanto', 'un', 'po', 'poca', 'poco', 'una', 'gran', 'proprio', 'sempre', 'ancora', 'già', 'non'), max: 2 }, w('fame', 'sete', 'sonno', 'freddo', 'caldo', 'paura', 'fretta', 'ragione', 'torto', 'voglia', 'pazienza')),
    ex: 'Ho molta fame.'
  },
  {
    id: 'v-avere-age', it: "avere … anni", level: 'A1',
    en: ['Age with avere', 'Age uses avere: ho trent\'anni (I\'m thirty). Quanti anni hai? (How old are you?)'],
    ar: ['العمر بالفعل avere', 'يُعبَّر عن العمر بالفعل avere: ho trent\'anni (عمري ثلاثون سنة). Quanti anni hai? (كم عمرك؟).'],
    find: either(seq(ALL_AVERE, or(NUM, re(/^\d+$/)), w('anni')), seq(ALL_AVERE, re(/^[a-zà-ù]+'anni$/)), seq(w('quanti'), w('anni'), ALL_AVERE)),
    ex: "Marco ha trent'anni."
  },
  {
    id: 'v-bisogno', it: 'avere bisogno di', level: 'A2',
    en: ['Avere bisogno di: "to need"', 'Ho bisogno di means "I need": ho bisogno di aiuto, ho bisogno di dormire.'],
    ar: ['avere bisogno di: «يحتاج إلى»', 'ho bisogno di تعني «أحتاج إلى»: ho bisogno di aiuto (أحتاج إلى مساعدة)، ho bisogno di dormire (أحتاج إلى النوم).'],
    find: seq(ALL_AVERE, { skip: ADV_MID, max: 1 }, w('bisogno')),
    ex: 'Ho bisogno di un caffè.'
  },
  {
    id: 'v-fare-weather', it: 'fa freddo', level: 'A1',
    en: ['Fa for the weather', 'Weather uses fare: fa freddo (it\'s cold), fa caldo, fa bel tempo.'],
    ar: ['fa للطقس', 'يُعبَّر عن الطقس بالفعل fare: fa freddo (الجوّ بارد)، fa caldo (الجوّ حارّ)، fa bel tempo (الطقس جميل).'],
    find: seq(w('fa', 'faceva', 'farà', 'fece', 'faccia', 'facesse'), { opt: w('molto', 'troppo', 'tanto', 'proprio', 'già', 'ancora', 'un', 'più') }, w('freddo', 'caldo', 'bel', 'brutto', 'fresco', 'freddissimo', 'caldissimo', 'buio')),
    ex: 'Oggi fa freddo.'
  },
  {
    id: 'v-fare-idioms', it: 'espressioni con fare', level: 'A1',
    en: ['Fare + an activity', 'Many daily activities use fare: fare colazione (have breakfast), fare la spesa (do the food shopping), fare una passeggiata.'],
    ar: ['fare مع النشاطات اليوميّة', 'كثير من النشاطات اليوميّة تُعبَّر عنه بـ fare: fare colazione (يتناول الفطور)، fare la spesa (يتسوّق الطعام)، fare una passeggiata (يتنزّه).'],
    find: seq(v('fare'), { opt: or(ART, w('due', 'tre', 'una', 'un', 'molte', 'tante', 'qualche', 'delle', 'dei')) }, w('colazione', 'spesa', 'passeggiata', 'passeggiate', 'doccia', 'bagno', 'foto', 'fotografia', 'fotografie', 'sport', 'shopping', 'attenzione', 'finta', 'festa', 'giro', 'pausa', 'domanda', 'domande', 'viaggio', 'fila', 'coda', 'pranzo', 'cena', 'lezione', 'compiti')),
    ex: 'Ogni mattina faccio colazione al bar.'
  },
  {
    id: 'v-stare-bene', it: 'stare bene', level: 'A1',
    en: ['Stare for how you are', 'Stare tells how someone is: come stai? (how are you?), sto bene (I\'m well).'],
    ar: ['stare للسؤال عن الحال', 'يُستعمل stare للتعبير عن الحال: come stai? (كيف حالك؟)، sto bene (أنا بخير).'],
    find: either(seq(w(...STARE), { opt: w('molto', 'abbastanza', 'proprio', 'non', 'tanto') }, w('bene', 'male', 'meglio', 'peggio', 'benissimo', 'malissimo', 'zitto', 'zitta', 'attento', 'attenta', 'attenti', 'tranquillo', 'tranquilla', 'fermo', 'ferma')), seq(w('come'), w(...STARE))),
    ex: 'Ciao, come stai?'
  },
  {
    id: 'v-ci-vuole', it: 'ci vuole', level: 'B1',
    en: ['Ci vuole: "it takes"', 'Ci vuole (singular) and ci vogliono (plural) say what something takes: ci vuole un\'ora, ci vogliono due uova.'],
    ar: ['ci vuole: «يلزم، يستغرق»', 'ci vuole (للمفرد) وci vogliono (للجمع) تدلّان على ما يلزم أو ما يستغرقه أمر ما: ci vuole un\'ora (يستغرق ساعة)، ci vogliono due uova (تلزم بيضتان).'],
    find: seq(w('ci'), { opt: w('non') }, w('vuole', 'vogliono', 'voleva', 'volevano', 'vorrà', 'vorranno', 'vorrebbe', 'vorrebbero', 'volle')),
    ex: "Per arrivare a Napoli ci vuole un'ora."
  },
  {
    id: 'v-modal', it: 'verbi modali', level: 'A1',
    en: ['Volere, potere, dovere + infinitive', 'These verbs take an infinitive straight after them: voglio andare (I want to go), posso entrare? (may I come in?), devo lavorare (I have to work).'],
    ar: ['volere وpotere وdovere مع المصدر', 'يأتي بعد هذه الأفعال مصدر مباشرةً: voglio andare (أريد أن أذهب)، posso entrare? (هل يمكنني الدخول؟)، devo lavorare (يجب أن أعمل).'],
    find: seq(and(v('volere', 'potere', 'dovere'), not(INF)), { skip: or(ADV_MID, CLITICS, w('non')), max: 2 }, INF),
    ex: 'Voglio andare a Napoli.'
  },
  {
    id: 'v-sapere-inf', it: 'sapere + infinito', level: 'A2',
    en: ['Sapere + infinitive: "know how to"', 'Sapere with an infinitive means "can, know how to": so nuotare (I can swim). Potere is "can" when it\'s possible or allowed.'],
    ar: ['sapere مع المصدر: «يعرف كيف»', 'sapere مع المصدر تعني «يحسن، يعرف كيف»: so nuotare (أحسن السباحة). أمّا potere فتعني «يستطيع» إذا كان الأمر ممكنًا أو مسموحًا.'],
    find: seq(and(v('sapere'), not(INF)), { skip: or(ADV_MID, w('non')), max: 1 }, INF),
    ex: 'Sai cucinare?'
  },
  {
    id: 'v-stare-gerundio', it: 'stare + gerundio', level: 'A2',
    en: ['Stare + -ando/-endo: "is doing right now"', 'Stare + the gerund describes an action in progress: sto leggendo (I\'m reading right now), stava piovendo (it was raining).'],
    ar: ['stare مع ‎-ando/‎-endo: «يفعل الآن»', 'stare مع صيغة الاستمرار (gerundio) تصف فعلًا جاريًا: sto leggendo (أقرأ الآن)، stava piovendo (كانت تمطر).'],
    find: seq(w(...STARE), { skip: or(ADV_MID, CLITICS), max: 2 }, GERUND),
    ex: 'Sto leggendo un libro.'
  },
  {
    id: 'v-stare-per', it: 'stare per', level: 'B1',
    en: ['Stare per: "about to"', 'Stare per + infinitive means something is about to happen: il treno sta per partire (the train is about to leave).'],
    ar: ['stare per: «على وشك»', 'stare per مع المصدر تعني أنّ الأمر على وشك الحدوث: il treno sta per partire (القطار على وشك الانطلاق).'],
    find: seq(w(...STARE), w('per'), INF),
    ex: 'Il treno sta per partire.'
  },
  {
    id: 'v-andare-a', it: 'andare a + infinito', level: 'A1',
    en: ['Andare a + infinitive', 'Andare (or venire) a + infinitive says why you go or come: vado a dormire (I\'m going to bed), vieni a mangiare (come and eat).'],
    ar: ['andare a مع المصدر', 'andare (أو venire) a مع المصدر تدلّ على غاية الذهاب أو المجيء: vado a dormire (أذهب لأنام)، vieni a mangiare (تعالَ لتأكل).'],
    find: seq(v('andare', 'venire', 'tornare', 'uscire', 'passare', 'correre'), { skip: ADV_MID, max: 1 }, w('a'), INF),
    ex: 'Vado a dormire.'
  },
  {
    id: 'v-verb-a-inf', it: 'verbo + a + infinito', level: 'A2',
    en: ['Verb + a + infinitive', 'Some verbs link to an infinitive with a: cominciare a, continuare a, imparare a, riuscire a, aiutare a: imparo a cucinare.'],
    ar: ['فعل + a + مصدر', 'بعض الأفعال تتّصل بالمصدر عبر a: cominciare a (يبدأ)، continuare a (يواصل)، imparare a (يتعلّم)، riuscire a (يتمكّن)، aiutare a (يساعد): imparo a cucinare (أتعلّم الطبخ).'],
    find: seq(v('cominciare', 'iniziare', 'continuare', 'imparare', 'riuscire', 'aiutare', 'provare', 'insegnare', 'abituarsi', 'mettersi', 'prepararsi', 'divertirsi', 'fermarsi', 'invitare', 'costringere', 'rinunciare', 'pensare'), { skip: or(ADV_MID, CLITICS), max: 2 }, w('a'), INF),
    ex: 'Comincia a piovere.'
  },
  {
    id: 'v-verb-di-inf', it: 'verbo + di + infinito', level: 'A2',
    en: ['Verb + di + infinitive', 'Many verbs link to an infinitive with di: decidere di, cercare di (try to), finire di, smettere di (stop), sperare di.'],
    ar: ['فعل + di + مصدر', 'كثير من الأفعال يتّصل بالمصدر عبر di: decidere di (يقرّر)، cercare di (يحاول)، finire di (ينهي)، smettere di (يكفّ عن)، sperare di (يأمل).'],
    find: seq(v('decidere', 'cercare', 'finire', 'smettere', 'provare', 'sperare', 'pensare', 'credere', 'ricordare', 'ricordarsi', 'dimenticare', 'dimenticarsi', 'chiedere', 'dire', 'permettere', 'promettere', 'sognare', 'temere', 'evitare', 'rifiutare', 'accettare', 'offrire', 'consigliare', 'proporre', 'tentare', 'scegliere', 'fingere', 'sembrare', 'cercare', 'ordinare', 'pregare'), { skip: or(ADV_MID, CLITICS), max: 2 }, w('di'), INF),
    ex: 'Ha deciso di partire.'
  },
  {
    id: 'v-fare-inf', it: 'fare + infinito', level: 'B1',
    en: ['Fare + infinitive: "have something done"', 'Fare + infinitive means making or having someone do something: mi fa ridere (he makes me laugh), faccio riparare la bici (I\'m getting the bike fixed).'],
    ar: ['fare مع المصدر: «يجعل غيره يفعل»', 'fare مع المصدر تعني أن تجعل غيرك يفعل شيئًا: mi fa ridere (يُضحكني)، faccio riparare la bici (أُصلِح الدرّاجة عند غيري).'],
    find: seq(and(v('fare'), not(INF)), { skip: ADV_MID, max: 1 }, and(INF, not(v('fare')))),
    ex: 'La storia mi fa ridere.'
  },
  {
    id: 'v-lasciare-inf', it: 'lasciare + infinito', level: 'B1',
    en: ['Lasciare + infinitive: "let"', 'Lasciare + infinitive means letting someone do something: lascia stare (let it be), mi lasci passare? (will you let me through?).'],
    ar: ['lasciare مع المصدر: «يدَع»', 'lasciare مع المصدر تعني أن تدَع غيرك يفعل شيئًا: lascia stare (دَعْه)، mi lasci passare? (أتدعني أمرّ؟).'],
    find: seq(and(v('lasciare'), not(INF)), { skip: ADV_MID, max: 1 }, INF),
    ex: 'Lascia stare, non importa.'
  },
  {
    id: 'v-da-inf', it: 'da + infinito', level: 'A2',
    en: ['Da + infinitive: "to do"', 'After a word like qualcosa or molto, da + infinitive means "to be done": qualcosa da mangiare (something to eat), ho molto da fare.'],
    ar: ['da مع المصدر', 'بعد كلمات مثل qualcosa وmolto تعني da مع المصدر «ممّا يُفعل»: qualcosa da mangiare (شيء يؤكل)، ho molto da fare (عندي الكثير لأفعله).'],
    find: seq(w('da'), INF),
    ex: 'Vuoi qualcosa da mangiare?'
  },
  {
    id: 'v-per-inf', it: 'per + infinito', level: 'A1',
    en: ['Per + infinitive: "in order to"', 'Per + infinitive gives a purpose: studio per imparare (I study to learn).'],
    ar: ['per مع المصدر: «لكي»', 'per مع المصدر تدلّ على الغاية: studio per imparare (أدرس لكي أتعلّم).'],
    find: when(seq(w('per'), { opt: w('non') }, INF), notAfter(w(...STARE))),
    ex: 'Prende il treno per andare al lavoro.'
  },
  {
    id: 'v-senza-inf', it: 'senza + infinito', level: 'A2',
    en: ['Senza + infinitive: "without doing"', 'Senza + infinitive means "without ‑ing": è uscito senza salutare (he left without saying goodbye).'],
    ar: ['senza مع المصدر: «من دون»', 'senza مع المصدر تعني «من دون أن»: è uscito senza salutare (خرج من دون أن يودّع).'],
    find: seq(w('senza'), INF),
    ex: 'È uscito senza salutare.'
  },
  {
    id: 'v-prima-di', it: 'prima di + infinito', level: 'A2',
    en: ['Prima di + infinitive: "before ‑ing"', 'Prima di + infinitive means "before doing": prima di mangiare (before eating).'],
    ar: ['prima di مع المصدر: «قبل أن»', 'prima di مع المصدر تعني «قبل أن»: prima di mangiare (قبل أن يأكل).'],
    find: seq(w('prima'), w('di'), INF),
    ex: 'Prima di mangiare mi lavo le mani.'
  },
  {
    id: 'v-dopo-aver', it: 'dopo + infinito passato', level: 'B1',
    en: ['Dopo aver …: "after ‑ing"', 'Dopo + avere or essere + participle means "after having done": dopo aver mangiato (after eating), dopo essere arrivato.'],
    ar: ['dopo aver …: «بعد أن»', 'dopo مع avere أو essere ثمّ اسم المفعول تعني «بعد أن فعل»: dopo aver mangiato (بعد أن أكل)، dopo essere arrivato (بعد أن وصل).'],
    find: seq(w('dopo'), w('aver', 'avere', 'esser', 'essere', 'essersi', 'averlo', 'averla', 'averli', 'averle', 'averne', 'avergli'), skipAdv, PP),
    ex: 'Dopo aver mangiato, esce.'
  },
  {
    id: 'v-e-adj-inf', it: 'è + aggettivo + infinito', level: 'A2',
    en: ['È difficile + infinitive', 'È + adjective + infinitive gives an opinion about doing something: è difficile capire (it\'s hard to understand). No "di" is needed.'],
    ar: ['è difficile مع المصدر', 'è مع الصفة ثمّ المصدر تعبّر عن رأي في فعل ما: è difficile capire (من الصعب أن نفهم). ولا حاجة إلى di.'],
    find: seq(w('è', 'era', 'sarà', 'sarebbe', 'fu'), { opt: w('molto', 'troppo', 'così', 'più', 'proprio', 'davvero') }, w('importante', 'difficile', 'facile', 'bello', 'bellissimo', 'necessario', 'possibile', 'impossibile', 'meglio', 'vietato', 'inutile', 'utile', 'normale', 'strano', 'giusto', 'ora', 'tempo', 'piacevole', 'pericoloso', 'divertente', 'faticoso', 'bene', 'male', 'brutto', 'proibito', 'permesso'), INF),
    ex: 'È difficile capire tutto.'
  },
  {
    id: 'v-bisogna', it: 'bisogna', level: 'A2',
    en: ['Bisogna: "you have to, one must"', 'Bisogna + infinitive says what must be done, in general: bisogna aspettare (we have to wait). It never changes person.'],
    ar: ['bisogna: «ينبغي، يجب»', 'bisogna مع المصدر تدلّ على ما يجب فعله بوجه عامّ: bisogna aspettare (يجب الانتظار). ولا تتغيّر بحسب الفاعل.'],
    find: seq(w('bisogna', 'bisognava', 'bisognerà', 'bisognerebbe', 'occorre', 'occorreva'), { opt: w('non') }, INF),
    ex: 'Bisogna aspettare il treno.'
  },
  {
    id: 'v-adj-di-inf', it: 'aggettivo + di + infinito', level: 'B1',
    en: ['Contento di + infinitive', 'Adjectives of feeling link to an infinitive with di: sono contento di vederti (I\'m happy to see you), stanco di aspettare.'],
    ar: ['contento di مع المصدر', 'صفات المشاعر تتّصل بالمصدر عبر di: sono contento di vederti (أنا سعيد برؤيتك)، stanco di aspettare (تعبتُ من الانتظار).'],
    find: seq(w('contento', 'contenta', 'contenti', 'contente', 'felice', 'felici', 'stanco', 'stanca', 'stanchi', 'stanche', 'sicuro', 'sicura', 'capace', 'capaci', 'orgoglioso', 'orgogliosa', 'triste', 'fiero', 'fiera', 'curioso', 'curiosa', 'libero', 'libera', 'certo', 'certa', 'lieto', 'lieta', 'stufo', 'stufa'), w('di'), INF),
    ex: 'Sono contento di vederti.'
  },
  {
    id: 'v-si-impersonale', it: 'si impersonale', level: 'B1',
    en: ['Si: "people, you, one"', 'Si + the he/she or they form talks about people in general: qui si mangia bene (you eat well here), si vendono case (houses for sale).'],
    ar: ['si لغير المعيَّن: «يُفعَل»', 'si مع صيغة الغائب تتحدّث عن الناس عامّةً، وتقابل المبنيّ للمجهول: qui si mangia bene (يُؤكل هنا جيّدًا)، si vendono case (تُباع بيوت).'],
    find: seq(w('si'), { opt: w('non') }, and(FINITE, or(person('he/she'), person('they')), v('dire', 'fare', 'mangiare', 'bere', 'vedere', 'parlare', 'vivere', 'potere', 'dovere', 'usare', 'sapere', 'entrare', 'uscire', 'arrivare', 'andare', 'vendere', 'comprare', 'affittare', 'cercare', 'pagare', 'prendere', 'capire', 'scrivere', 'leggere', 'ballare', 'lavorare', 'dormire', 'cucinare', 'raccontare', 'aprire', 'chiudere', 'beve', 'servire', 'spendere', 'sentire'))),
    ex: 'In questo ristorante si mangia bene.'
  },
  {
    id: 'v-passive-stato', it: 'passivo', level: 'B1',
    en: ['The passive: "was done"', 'Essere + participle makes the passive; the participle agrees with the subject. Stato marks the past: la casa è stata costruita (the house was built).'],
    ar: ['المبنيّ للمجهول', 'essere مع اسم المفعول تصوغ المبنيّ للمجهول، ويطابق اسمُ المفعول الفاعلَ. وتدلّ stato على الماضي: la casa è stata costruita (بُني البيت).'],
    find: seq(ALL_ESSERE, w('stato', 'stata', 'stati', 'state'), skipAdv, PP_OTHER),
    ex: 'La chiesa è stata costruita nel Seicento.'
  },
  {
    id: 'v-passive-venire', it: 'passivo con venire', level: 'B2',
    en: ['Venire + participle: passive', 'Venire + participle is a passive for actions: viene servito caldo (it is served hot). It is used only in simple tenses.'],
    ar: ['venire مع اسم المفعول: المجهول', 'venire مع اسم المفعول صيغة للمبنيّ للمجهول تدلّ على الحدث: viene servito caldo (يُقدَّم ساخنًا). ولا تُستعمل إلّا في الأزمنة البسيطة.'],
    find: seq(w('viene', 'vengono', 'veniva', 'venivano', 'verrà', 'verranno', 'venne', 'vennero', 'verrebbe', 'venga', 'vengo', 'vieni'), skipAdv, PP_OTHER),
    ex: 'Il pane viene venduto la mattina.'
  },
  {
    id: 'v-gerund', it: 'gerundio', level: 'B1',
    en: ['The gerund: "while ‑ing, by ‑ing"', 'On its own, -ando/-endo means "while" or "by" doing: camminando, ho visto Anna (while walking, I saw Anna).'],
    ar: ['صيغة الاستمرار (gerundio)', 'إذا جاءت ‎-ando/‎-endo وحدها دلّت على «بينما» أو «بواسطة»: camminando, ho visto Anna (بينما كنتُ أمشي رأيتُ آنا).'],
    find: when(one(GERUND), notAfter(or(w(...STARE), CLITICS, ADV_MID))),
    ex: 'Camminando per la strada, ho visto Anna.'
  },

  // ======== Past ========
  {
    id: 'past-pp-avere', it: 'passato prossimo con avere', level: 'A1', lens: 'past',
    en: ['Passato prossimo with avere', 'Most verbs make their past with avere + the participle: ho mangiato (I ate, I have eaten). The participle does not change.'],
    ar: ['الماضي القريب مع avere', 'أغلب الأفعال تصوغ ماضيها بـ avere مع اسم المفعول: ho mangiato (أكلتُ). ولا يتغيّر اسم المفعول.'],
    find: seq(avere(AVERE_PRES), { skip: or(ADV_MID, w('non')), max: 2 }, PP_AVERE),
    ex: 'Ieri ho mangiato una pizza.'
  },
  {
    id: 'past-pp-essere', it: 'passato prossimo con essere', level: 'A1', lens: 'past',
    en: ['Passato prossimo with essere', 'Verbs of movement and change (andare, venire, arrivare, nascere…) use essere, and the participle agrees: Anna è andata, siamo arrivati.'],
    ar: ['الماضي القريب مع essere', 'أفعال الحركة والتحوّل (andare وvenire وarrivare وnascere…) تستعمل essere، ويطابق اسمُ المفعول الفاعلَ: Anna è andata (ذهبت آنا)، siamo arrivati (وصلنا).'],
    find: unless(seq(w(...ESSERE_PRES), { skip: or(ADV_MID, w('non')), max: 2 }, PP_ESSERE), seq(REFL, w(...ESSERE_PRES))),
    ex: 'Anna è andata a Venezia.'
  },
  {
    id: 'past-pp-reflexive', it: 'passato prossimo riflessivo', level: 'A2', lens: 'past',
    en: ['Reflexive verbs in the past', 'Reflexive verbs always use essere in the past, and the participle agrees: mi sono svegliato, si è seduta.'],
    ar: ['الأفعال الانعكاسيّة في الماضي', 'تستعمل الأفعالُ الانعكاسيّة essere دائمًا في الماضي، ويطابق اسمُ المفعول الفاعلَ: mi sono svegliato (استيقظتُ)، si è seduta (جلستْ).'],
    find: seq(REFL, { opt: w('ne') }, w(...ESSERE_PRES, ...ESSERE_IMPF), skipAdv, PP_OTHER),
    ex: 'Stamattina mi sono svegliato tardi.'
  },
  {
    id: 'past-imperfetto', it: 'imperfetto', level: 'A2', lens: 'past',
    en: ['Imperfetto: "was ‑ing, used to"', 'The imperfect describes the background, habits and states in the past: da bambino giocavo (as a child I used to play), era tardi (it was late).'],
    ar: ['الماضي الاستمراريّ (imperfetto)', 'يصف الماضي الاستمراريّ الخلفيّة والعادات والأحوال في الماضي: da bambino giocavo (في صغري كنتُ ألعب)، era tardi (كان الوقت متأخّرًا).'],
    find: unless(
      when(one(IMPF), (m, ws) => {
        const t = ws[m[0]!]!;
        return !(t.low === 'era' && prev(m, ws)?.low === "un'");
      }),
      seq(w(...ESSERE_IMPF, ...AVERE_IMPF), { opt: w('non') }, skipAdv, PP)
    ),
    ex: 'Da bambino abitavo in Sicilia.'
  },
  {
    id: 'past-mentre', it: 'mentre + imperfetto', level: 'B1', lens: 'past',
    en: ['Mentre + imperfect', 'Mentre (while) usually takes the imperfect for the longer action; the passato prossimo tells what happened during it: mentre leggevo, è arrivato Marco.'],
    ar: ['mentre مع الماضي الاستمراريّ', 'تأتي mentre (بينما) عادةً مع الماضي الاستمراريّ للحدث الممتدّ، ويروي الماضي القريب ما وقع في أثنائه: mentre leggevo, è arrivato Marco (بينما كنتُ أقرأ وصل ماركو).'],
    find: near(w('mentre'), IMPF, 3),
    ex: 'Mentre leggevo, è arrivato Marco.'
  },
  {
    id: 'past-remoto', it: 'passato remoto', level: 'B1', lens: 'past',
    en: ['Passato remoto: the story past', 'The passato remoto tells finished events in stories and history: nacque nel 1890 (he was born in 1890). In speech, the passato prossimo is more common.'],
    ar: ['الماضي البعيد (passato remoto)', 'يُروى بالماضي البعيد ما انتهى من أحداث في القصص والتاريخ: nacque nel 1890 (وُلد سنة 1890). أمّا في الكلام اليوميّ فالماضي القريب أشيع.'],
    find: when(one(or(and(VERB, tag(/^simple past/)), w(...REMOTO_IRR))), notAfter(or(w(...AVERE_PRES, ...AVERE_IMPF, ...ESSERE_PRES, ...ESSERE_IMPF, ...DEF_ART, 'molto', 'molte', 'tante', 'due', 'tre', 'sono', 'mi', 'ti', 'ci', 'vi'), CLITICS))),
    ex: 'Il violinista nacque a Cremona.'
  },
  {
    id: 'past-trapassato', it: 'trapassato prossimo', level: 'B1', lens: 'past',
    en: ['Trapassato: "had done"', 'Avevo or ero + participle tells what had already happened before another past event: quando sono arrivato, il treno era già partito.'],
    ar: ['الماضي التامّ (trapassato): «كان قد فعل»', 'avevo أو ero مع اسم المفعول يدلّ على ما كان قد حدث قبل حدث ماضٍ آخر: quando sono arrivato, il treno era già partito (حين وصلتُ كان القطار قد انطلق).'],
    find: either(seq(avere(AVERE_IMPF), { skip: or(ADV_MID, w('non')), max: 2 }, PP_AVERE), seq(w(...ESSERE_IMPF), { skip: or(ADV_MID, w('non')), max: 2 }, PP_ESSERE)),
    ex: 'Quando sono arrivato, il treno era già partito.'
  },
  {
    id: 'past-appena', it: 'appena (just)', level: 'A2', lens: 'past',
    en: ['Appena: "just" happened', 'Between the auxiliary and the participle, appena means "just": ho appena mangiato (I\'ve just eaten).'],
    ar: ['appena بمعنى «للتوّ»', 'إذا جاءت appena بين الفعل المساعد واسم المفعول دلّت على «للتوّ، منذ قليل»: ho appena mangiato (أكلتُ للتوّ).'],
    find: seq(w(...AVERE_PRES, ...ESSERE_PRES, ...AVERE_IMPF, ...ESSERE_IMPF), w('appena'), PP),
    ex: 'Il treno è appena partito.'
  },
  {
    id: 'past-mai-ever', it: 'mai (ever)', level: 'A2', lens: 'past',
    en: ['Mai in a question: "ever"', 'In a question without non, mai means "ever": sei mai stato a Roma? (have you ever been to Rome?)'],
    ar: ['mai في السؤال: «يومًا ما»', 'في السؤال الخالي من non تعني mai «من قبل، يومًا ما»: sei mai stato a Roma? (هل زرتَ روما من قبل؟).'],
    find: when(one(and(w('mai'), q)), (_m, ws) => !ws.some((t) => t.low === 'non')),
    ex: 'Sei mai stato a Venezia?'
  },

  // ======== Future and conditional ========
  {
    id: 'fut-semplice', it: 'futuro semplice', level: 'A2', lens: 'future',
    en: ['The future', 'The future ends in -rò, -rai, -rà: domani partirò (tomorrow I\'ll leave). Italian often uses the present for plans too: domani parto.'],
    ar: ['المستقبل', 'ينتهي المستقبل بـ ‎-rò و‎-rai و‎-rà: domani partirò (سأنطلق غدًا). وكثيرًا ما تستعمل الإيطاليّة المضارع للخطط القريبة: domani parto.'],
    find: unless(one(FUT), seq(w(...AVERE_FUT, ...ESSERE_FUT), skipAdv, PP)),
    ex: 'Domani partirò per Roma.'
  },
  {
    id: 'fut-anteriore', it: 'futuro anteriore', level: 'B1', lens: 'future',
    en: ['Futuro anteriore: "will have done"', 'Avrò or sarò + participle: quando avrò finito, ti chiamo (when I\'ve finished, I\'ll call you).'],
    ar: ['المستقبل التامّ: «سيكون قد فعل»', 'avrò أو sarò مع اسم المفعول: quando avrò finito, ti chiamo (حين أكون قد انتهيتُ أتّصل بك).'],
    find: either(seq(w(...AVERE_FUT), skipAdv, PP_AVERE), seq(w(...ESSERE_FUT), skipAdv, PP_ESSERE)),
    ex: 'Quando avrò finito, ti chiamo.'
  },
  {
    id: 'cond-vorrei', it: 'vorrei, potrei', level: 'A1', lens: 'future',
    en: ['Vorrei: the polite "I\'d like"', 'The conditional of volere and potere makes polite requests: vorrei un caffè (I\'d like a coffee), potrebbe aiutarmi? (could you help me?)'],
    ar: ['vorrei: «أودّ» بأدب', 'الشرطيّ من volere وpotere يُستعمل للطلب المهذّب: vorrei un caffè (أودّ قهوة)، potrebbe aiutarmi? (هل يمكنك مساعدتي؟).'],
    find: one(w('vorrei', 'vorremmo', 'vorresti', 'vorrebbe', 'potrei', 'potresti', 'potrebbe', 'potremmo', 'potreste')),
    ex: 'Vorrei un cappuccino, per favore.'
  },
  {
    id: 'cond-dovresti', it: 'dovresti', level: 'A2', lens: 'future',
    en: ['Dovresti: "you should"', 'The conditional of dovere gives advice: dovresti riposare (you should rest).'],
    ar: ['dovresti: «ينبغي لك»', 'الشرطيّ من dovere يُستعمل للنصح: dovresti riposare (ينبغي لك أن تستريح).'],
    find: one(w('dovrei', 'dovresti', 'dovrebbe', 'dovremmo', 'dovreste', 'dovrebbero')),
    ex: 'Dovresti riposare un po\'.'
  },
  {
    id: 'cond-presente', it: 'condizionale presente', level: 'A2', lens: 'future',
    en: ['The conditional: "would"', 'The conditional ends in -rei, -resti, -rebbe and means "would": mi piacerebbe viaggiare (I would like to travel).'],
    ar: ['الشرطيّ: «لَـ… لو»', 'ينتهي الشرطيّ بـ ‎-rei و‎-resti و‎-rebbe ويدلّ على ما يحدث لو تحقّق شرط، أو على التمنّي: mi piacerebbe viaggiare (أودّ لو أسافر).'],
    find: unless(one(and(COND, not(w('vorrei', 'vorremmo', 'vorresti', 'vorrebbe', 'potrei', 'potresti', 'potrebbe', 'potremmo', 'potreste', 'dovrei', 'dovresti', 'dovrebbe', 'dovremmo', 'dovreste', 'dovrebbero')))), seq(w(...AVERE_COND, ...ESSERE_COND), skipAdv, PP)),
    ex: 'Mi piacerebbe vivere a Venezia.'
  },
  {
    id: 'cond-passato', it: 'condizionale passato', level: 'B1', lens: 'future',
    en: ['"Would have done"', 'Avrei or sarei + participle: avrei voluto venire (I would have liked to come). After a past verb it also gives a future in the past: ha detto che sarebbe venuto.'],
    ar: ['«كان سيفعل»', 'avrei أو sarei مع اسم المفعول: avrei voluto venire (كنتُ أودّ لو جئتُ). وبعد فعل ماضٍ يدلّ على المستقبل في الماضي: ha detto che sarebbe venuto (قال إنّه سيأتي).'],
    find: either(seq(w(...AVERE_COND), skipAdv, PP_AVERE), seq(w(...ESSERE_COND), skipAdv, PP_ESSERE)),
    ex: 'Avrei voluto venire con te.'
  },
  {
    id: 'if-real', it: 'periodo ipotetico (realtà)', level: 'A2', lens: 'linkers',
    en: ['Se + present: a real "if"', 'For something likely, se takes the present (or future): se piove, resto a casa (if it rains, I stay home).'],
    ar: ['se مع المضارع: شرط ممكن', 'للأمر المحتمل الوقوع تأتي se مع المضارع (أو المستقبل): se piove, resto a casa (إن أمطرت بقيتُ في البيت).'],
    find: seq(w('se'), { skip: or(CLITICS, w('non', 'tu', 'io', 'lui', 'lei', 'noi', 'voi', 'loro')), max: 2 }, and(or(PRES, FUT, w(...ESSERE_PRES, ...AVERE_PRES)), not(PAST_SUBJ))),
    ex: 'Se piove, resto a casa.'
  },

  // ======== Congiuntivo ========
  {
    id: 'cong-opinione', it: 'congiuntivo dopo penso che', level: 'B1', lens: 'congiuntivo',
    en: ['Congiuntivo after penso che', 'After verbs of opinion (pensare, credere, sembrare) + che, the verb goes into the congiuntivo: penso che sia vero (I think it\'s true).'],
    ar: ['صيغة الاحتمال بعد penso che', 'بعد أفعال الرأي (pensare وcredere وsembrare) مع che يأتي الفعل بصيغة الاحتمال (congiuntivo): penso che sia vero (أظنّ أنّه صحيح).'],
    find: cheThen(v('pensare', 'credere', 'sembrare', 'parere', 'immaginare', 'ritenere', 'supporre', 'dubitare'), ANY_SUBJ),
    ex: 'Penso che sia vero.'
  },
  {
    id: 'cong-volonta', it: 'congiuntivo dopo voglio che', level: 'B1', lens: 'congiuntivo',
    en: ['Congiuntivo after voglio che', 'When you want someone else to do something, use che + congiuntivo: voglio che tu venga (I want you to come).'],
    ar: ['صيغة الاحتمال بعد voglio che', 'إذا أردتَ أن يفعل غيرك شيئًا استعملتَ che مع صيغة الاحتمال: voglio che tu venga (أريد أن تأتي).'],
    find: cheThen(v('volere', 'preferire', 'desiderare', 'chiedere', 'pretendere', 'ordinare', 'aspettare', 'aspettarsi', 'lasciare', 'permettere', 'insistere', 'esigere'), ANY_SUBJ),
    ex: 'Voglio che tu venga con me.'
  },
  {
    id: 'cong-emozione', it: 'congiuntivo dopo spero che', level: 'B1', lens: 'congiuntivo',
    en: ['Congiuntivo after spero che', 'Hopes, fears and feelings + che take the congiuntivo: spero che stia bene (I hope she\'s well), ho paura che piova.'],
    ar: ['صيغة الاحتمال بعد spero che', 'الرجاء والخوف والمشاعر مع che تأخذ صيغة الاحتمال: spero che stia bene (أرجو أن تكون بخير)، ho paura che piova (أخشى أن تمطر).'],
    find: cheThen(or(v('sperare', 'temere', 'dispiacere', 'piacere'), w('paura', 'contento', 'contenta', 'felice', 'felici', 'contenti', 'peccato', 'strano')), ANY_SUBJ),
    ex: 'Spero che tu stia bene.'
  },
  {
    id: 'cong-impersonale', it: 'congiuntivo dopo è importante che', level: 'B1', lens: 'congiuntivo',
    en: ['Congiuntivo after è importante che', 'Impersonal phrases like è importante che, è possibile che and bisogna che take the congiuntivo: è meglio che tu parta (you\'d better leave).'],
    ar: ['صيغة الاحتمال بعد è importante che', 'العبارات غير الشخصيّة مثل è importante che وè possibile che وbisogna che تأخذ صيغة الاحتمال: è meglio che tu parta (الأفضل أن تنطلق).'],
    find: cheThen(w('importante', 'possibile', 'impossibile', 'probabile', 'improbabile', 'meglio', 'necessario', 'giusto', 'normale', 'bene', 'bisogna', 'bisognava', 'occorre', 'basta', 'difficile', 'facile', 'naturale', 'utile', 'inutile', 'ora'), ANY_SUBJ, 2),
    ex: 'È importante che tu dorma bene.'
  },
  {
    id: 'cong-congiunzioni', it: 'congiunzioni + congiuntivo', level: 'B1', lens: 'congiuntivo',
    en: ['Benché, prima che, affinché + congiuntivo', 'Some linking words always take the congiuntivo: benché piova (although it\'s raining), prima che arrivi (before he arrives), affinché tu capisca (so that you understand).'],
    ar: ['benché وprima che وaffinché مع صيغة الاحتمال', 'بعض أدوات الربط تأخذ صيغة الاحتمال دائمًا: benché piova (مع أنّها تمطر)، prima che arrivi (قبل أن يصل)، affinché tu capisca (لكي تفهم).'],
    find: either(near(w('benché', 'sebbene', 'affinché', 'purché', 'nonostante', 'qualora'), ANY_SUBJ, 4), cheThen(w('prima', 'senza', 'meno', 'dopo'), ANY_SUBJ, 1)),
    ex: 'Benché piova, esco.'
  },
  {
    id: 'cong-imperfetto', it: 'congiuntivo imperfetto', level: 'B1', lens: 'congiuntivo',
    en: ['Congiuntivo imperfetto', 'After a past or conditional verb, the congiuntivo moves to the imperfect: voleva che tu venissi (she wanted you to come), pensavo che fosse vero.'],
    ar: ['صيغة الاحتمال في الماضي (congiuntivo imperfetto)', 'بعد فعل ماضٍ أو شرطيّ تنتقل صيغة الاحتمال إلى الماضي: voleva che tu venissi (أرادت أن تأتي)، pensavo che fosse vero (كنتُ أظنّ أنّه صحيح).'],
    find: cheThen(or(IMPF, COND, PP, and(VERB, tag(/^simple past/)), w(...REMOTO_IRR)), PAST_SUBJ, 3),
    ex: 'Voleva che tu venissi alla festa.'
  },
  {
    id: 'cong-passato', it: 'congiuntivo passato', level: 'B1', lens: 'congiuntivo',
    en: ['Congiuntivo passato', 'Abbia or sia + participle is the past congiuntivo: penso che sia partito (I think he has left), spero che tu abbia dormito.'],
    ar: ['صيغة الاحتمال الماضية (congiuntivo passato)', 'abbia أو sia مع اسم المفعول هي صيغة الاحتمال للماضي: penso che sia partito (أظنّ أنّه قد غادر)، spero che tu abbia dormito (أرجو أنّك نمتَ).'],
    find: either(seq(w(...AVERE_SUBJ), skipAdv, PP_AVERE), seq(w('sia', 'siano', 'siate'), skipAdv, PP_ESSERE)),
    ex: 'Penso che Marco sia già partito.'
  },
  {
    id: 'cong-come-se', it: 'come se', level: 'B1', lens: 'congiuntivo',
    en: ['Come se: "as if"', 'Come se always takes the imperfect or pluperfect congiuntivo: parla come se fosse il capo (he talks as if he were the boss).'],
    ar: ['come se: «كأنّ»', 'تأخذ come se دائمًا صيغة الاحتمال الماضية: parla come se fosse il capo (يتكلّم كأنّه الرئيس).'],
    find: seq(w('come'), w('se'), { skip: or(CLITICS, w('non', 'tu', 'io', 'lui', 'lei', 'noi', 'voi', 'loro', 'nulla', 'niente')), max: 2 }, PAST_SUBJ),
    ex: 'Parla come se fosse il capo.'
  },
  {
    id: 'if-unreal', it: 'periodo ipotetico (possibilità)', level: 'B1', lens: 'congiuntivo',
    en: ['Se + imperfect congiuntivo: "if I were"', 'For an imagined situation, se takes the imperfect congiuntivo and the result is in the conditional: se avessi tempo, viaggerei (if I had time, I would travel).'],
    ar: ['se مع صيغة الاحتمال الماضية: «لو»', 'للحالة المتخيَّلة تأتي se مع صيغة الاحتمال الماضية، ويأتي الجواب بالشرطيّ: se avessi tempo, viaggerei (لو كان عندي وقت لسافرتُ).'],
    find: when(seq(w('se'), { skip: or(CLITICS, w('non', 'tu', 'io', 'lui', 'lei', 'noi', 'voi', 'loro')), max: 2 }, PAST_SUBJ), (m, ws) => ws.some((t) => COND(t)) && !ws.some((t, i) => i > m.at(-1)! && PP(t) && i === m.at(-1)! + 1)),
    ex: 'Se avessi tempo, viaggerei di più.'
  },
  {
    id: 'if-past', it: 'periodo ipotetico (irrealtà)', level: 'B2', lens: 'congiuntivo',
    en: ['"If I had known"', 'For the past that didn\'t happen: se + avessi/fossi + participle, then avrei/sarei + participle: se l\'avessi saputo, sarei venuto.'],
    ar: ['«لو كنتُ عرفتُ»', 'للماضي الذي لم يقع: se مع avessi أو fossi واسم المفعول، ثمّ avrei أو sarei واسم المفعول: se l\'avessi saputo, sarei venuto (لو كنتُ عرفتُ لجئتُ).'],
    find: seq(w('se'), { skip: or(CLITICS, w('non', 'tu', 'io', 'lui', 'lei', 'noi', 'voi', 'loro')), max: 2 }, or(w('avessi', 'avesse', 'avessimo', 'aveste', 'avessero', 'fossi', 'fosse', 'fossimo', 'foste', 'fossero'), re(/^l'(avessi|avesse|avessimo|avessero)$/)), skipAdv, PP),
    ex: "Se l'avessi saputo, sarei venuto."
  },

  // ======== Commands ========
  {
    id: 'imp-tu', it: 'imperativo (tu)', level: 'A2', lens: 'imperative',
    en: ['A command to a friend', 'The tu command: -are verbs end in -a (guarda!), -ere and -ire in -i (prendi! senti!).'],
    ar: ['الأمر للمخاطَب المفرد', 'صيغة الأمر للمخاطَب (tu): أفعال ‎-are تنتهي بـ ‎-a (guarda!)، وأفعال ‎-ere و‎-ire تنتهي بـ ‎-i (prendi! senti!).'],
    find: when(one(and(VERB, lemTag(null, /^imperative, you$/), (t) => exclaim(t))), (m) => m[0]! <= 1),
    ex: 'Guarda, Marco!'
  },
  {
    id: 'imp-negative', it: 'imperativo negativo', level: 'A2', lens: 'imperative',
    en: ['"Don\'t!" to a friend', 'A negative command to one friend is non + the infinitive: non toccare! (don\'t touch!), non preoccuparti! (don\'t worry!).'],
    ar: ['النهي للمخاطَب المفرد', 'النهي للمخاطَب المفرد يكون بـ non مع المصدر: non toccare! (لا تلمس!)، non preoccuparti! (لا تقلق!).'],
    find: when(seq(w('non'), { skip: CLITICS, max: 2 }, INF), (m, ws) => m[0] === 0 || ['e', 'ma', 'però', 'dai', 'ti', 'mi', 'prego'].includes(prev(m, ws)!.low) || /[,:;!]\s*$/.test(ws[0]!.sent.slice(0, ws[m[0]!]!.start))),
    ex: 'Non preoccuparti, va tutto bene.'
  },
  {
    id: 'imp-lei', it: 'imperativo formale (Lei)', level: 'A2', lens: 'imperative',
    en: ['A polite command', 'With Lei, commands use the congiuntivo form: scusi (excuse me), senta (listen), venga (come), si accomodi (please sit down).'],
    ar: ['الأمر بأدب', 'مع Lei يُستعمل للأمر شكل صيغة الاحتمال: scusi (المعذرة)، senta (اسمع من فضلك)، venga (تفضّل بالمجيء)، si accomodi (تفضّل بالجلوس).'],
    find: when(either(one(w('scusi', 'senta', 'guardi', 'venga', 'entri', 'prenda', 'dica', 'aspetti', 'ascolti', 'vada', 'giri', 'faccia', 'prego')), seq(w('si'), w('accomodi', 'sieda', 'figuri')), seq(w('mi'), w('dica', 'scusi'))), (m) => m[0]! <= 2),
    ex: 'Scusi, dov\'è la stazione?'
  },
  {
    id: 'imp-noi', it: 'imperativo (noi)', level: 'A2', lens: 'imperative',
    en: ['Andiamo!: "let\'s"', 'The noi form, said as a suggestion, means "let\'s": andiamo! (let\'s go), mangiamo! (let\'s eat).'],
    ar: ['andiamo!: «هيّا بنا»', 'صيغة noi إذا قيلت اقتراحًا تعني «هيّا نفعل»: andiamo! (هيّا بنا)، mangiamo! (هيّا نأكل).'],
    find: when(one(and(VERB, re(/iamo$/), (t) => exclaim(t))), (m, ws) => m[0] === 0 || ['dai', 'su', 'allora', 'ragazzi', 'forza', 'bene'].includes(prev(m, ws)!.low)),
    ex: 'Dai, andiamo!'
  },
  {
    id: 'imp-clitic', it: 'imperativo + pronome', level: 'A2', lens: 'imperative',
    en: ['A pronoun joined to a command', 'With a tu, noi or voi command, the pronoun joins the end: guardalo (look at it), dimmi (tell me), prendiamolo.'],
    ar: ['ضمير متّصل بفعل الأمر', 'مع الأمر لـ tu وnoi وvoi يتّصل الضمير بآخر الفعل: guardalo (انظر إليه)، dimmi (قل لي)، prendiamolo (لنأخذه).'],
    find: one(and(VERB, tag(/^imperative/), (t) => t.parts.length > 1, not(INF), not(GERUND), not(re(/^da(l|gl|i$)/)))),
    ex: 'Dimmi la verità.'
  },

  // ======== Negation and questions ========
  {
    id: 'neg-non', it: 'non', level: 'A1',
    en: ['Non: "not"', 'Non goes before the verb (and before any pronoun): non parlo inglese, non lo so.'],
    ar: ['non: «لا، ليس»', 'تأتي non قبل الفعل (وقبل الضمير إن وُجد): non parlo inglese (لا أتكلّم الإنجليزيّة)، non lo so (لا أعرف).'],
    find: seq(w('non'), { skip: CLITICS, max: 2 }, or(VERB, w(...AVERE_PRES, ...ESSERE_PRES, "c'è", "c'era"))),
    ex: 'Non parlo inglese.'
  },
  {
    id: 'neg-double', it: 'doppia negazione', level: 'A2',
    en: ['Non … mai, non … niente', 'Italian keeps non with mai, niente, nessuno: non vedo niente (I don\'t see anything), non è mai venuto (he never came).'],
    ar: ['non … mai وnon … niente', 'تُبقي الإيطاليّة non مع mai وniente وnessuno: non vedo niente (لا أرى شيئًا)، non è mai venuto (لم يأتِ قطّ).'],
    find: near(w('non'), w('mai', 'niente', 'nulla', 'nessuno', 'nessuna', 'nessun', 'neanche', 'nemmeno', 'neppure', 'mica', 'affatto', 'per niente'), 5),
    ex: 'Non vedo niente.'
  },
  {
    id: 'neg-piu', it: 'non … più', level: 'A2',
    en: ['Non … più: "no longer"', 'Non … più means "not any more, no longer": non abito più qui (I don\'t live here any more).'],
    ar: ['non … più: «لم يعد»', 'non … più تعني «لم يعد، لم يعُد كذلك»: non abito più qui (لم أعد أسكن هنا).'],
    find: when(near(w('non'), w('più'), 4), (m, ws) => {
      const next = ws[m[1]! + 1];
      return !next || !(onlyPos('adj')(next) || w('di', 'che')(next));
    }),
    ex: 'Non abito più a Roma.'
  },
  {
    id: 'neg-ancora', it: 'non … ancora', level: 'A2',
    en: ['Non … ancora: "not yet"', 'Non … ancora means "not yet": non è ancora arrivato (he hasn\'t arrived yet).'],
    ar: ['non … ancora: «لم … بعد»', 'non … ancora تعني «لم … بعد»: non è ancora arrivato (لم يصل بعد).'],
    find: near(w('non'), w('ancora'), 4),
    ex: 'Il treno non è ancora arrivato.'
  },
  {
    id: 'neg-ne-ne', it: 'né … né', level: 'B1',
    en: ['Né … né: "neither … nor"', 'Né … né means "neither … nor", usually with non before the verb: non bevo né caffè né tè.'],
    ar: ['né … né: «لا … ولا»', 'né … né تعني «لا … ولا»، وغالبًا ما تسبق non الفعل: non bevo né caffè né tè (لا أشرب قهوة ولا شايًا).'],
    find: near(w('né'), w('né'), 6),
    ex: 'Non bevo né caffè né tè.'
  },
  {
    id: 'q-words', it: 'parole interrogative', level: 'A1',
    en: ['A question word', 'Chi (who), cosa (what), dove (where), quando (when), come (how), perché (why), quanto (how much). The word order often stays the same; the voice rises.'],
    ar: ['أداة استفهام', 'chi (مَن)، cosa (ماذا)، dove (أين)، quando (متى)، come (كيف)، perché (لماذا)، quanto (كم). وغالبًا ما يبقى ترتيب الكلمات كما هو، ويرتفع الصوت في آخر السؤال.'],
    find: one(and(w('chi', 'cosa', 'che', 'dove', 'quando', 'come', 'perché', 'quanto', 'quanta', 'quanti', 'quante', 'quale', 'quali', 'qual', "dov'è", "com'è", "cos'è", "qual'è"), q, (t) => t.i <= 2 || /[,:]\s*$/.test(t.sent.slice(0, t.start)))),
    ex: 'Dove abiti?'
  },
  {
    id: 'q-quanto', it: 'quanto, quanti', level: 'A1',
    en: ['Quanto agrees with its noun', 'Quanto (how much, how many) agrees like an adjective: quanto tempo, quanta acqua, quanti anni, quante persone.'],
    ar: ['quanto تطابق الاسم', 'تطابق quanto (كم) الاسمَ كما تطابقه الصفة: quanto tempo، quanta acqua، quanti anni، quante persone.'],
    find: seq(w('quanto', 'quanta', 'quanti', 'quante'), NOUN),
    ex: 'Quanti anni hai?'
  },
  {
    id: 'excl-che', it: 'Che bello!', level: 'A1',
    en: ['Che …!: "How …!"', 'Che + adjective or noun makes an exclamation: che bello! (how lovely!), che peccato! (what a pity!).'],
    ar: ['che …!: «ما أجمل!»', 'che مع الصفة أو الاسم تصوغ التعجّب: che bello! (ما أجمله!)، che peccato! (يا للأسف!).'],
    find: when(seq(w('che'), { opt: w('bel', 'bella', 'brutto', 'brutta', 'gran', 'grande') }, or(ADJ, NOUN)), (m, ws) => m[0] === 0 && exclaim(ws[0]!)),
    ex: 'Che bello!'
  },

  // ======== Linking words ========
  {
    id: 'link-perche', it: 'perché (causa)', level: 'A1', lens: 'linkers',
    en: ['Perché: "because"', 'In a statement, perché means "because". In a question it means "why": perché? Perché sono stanco.'],
    ar: ['perché: «لأنّ»', 'في الجملة الخبريّة تعني perché «لأنّ»، وفي السؤال تعني «لماذا»: perché? Perché sono stanco (لماذا؟ لأنّي متعب).'],
    find: one(and(w('perché'), (t) => !question(t) || t.i > 2)),
    ex: 'Resto a casa perché sono stanco.'
  },
  {
    id: 'link-quando', it: 'quando', level: 'A1', lens: 'linkers',
    en: ['Quando: "when"', 'Quando joins two events in time: quando arrivo, ti chiamo (when I arrive, I\'ll call you).'],
    ar: ['quando: «عندما»', 'تربط quando بين حدثين في الزمن: quando arrivo, ti chiamo (عندما أصل أتّصل بك).'],
    find: one(and(w('quando'), notQ)),
    ex: 'Quando arrivo, ti chiamo.'
  },
  {
    id: 'link-mentre', it: 'mentre', level: 'A2', lens: 'linkers',
    en: ['Mentre: "while"', 'Mentre means "while": two things at the same time, or a contrast: io lavoro, mentre lui dorme.'],
    ar: ['mentre: «بينما»', 'تعني mentre «بينما»: لحدثين في وقت واحد، أو للمقابلة بين أمرين: io lavoro, mentre lui dorme (أنا أعمل بينما هو نائم).'],
    find: one(w('mentre')),
    ex: 'Mentre aspetta, legge il giornale.'
  },
  {
    id: 'link-ma', it: 'ma, però', level: 'A1', lens: 'linkers',
    en: ['Ma and però: "but"', 'Ma and però both mean "but". Però can also come after the verb: è caro, però è buono.'],
    ar: ['ma وperò: «لكنّ»', 'ma وperò كلتاهما بمعنى «لكنّ». ويمكن أن تأتي però بعد الفعل أيضًا: è caro, però è buono (غالٍ لكنّه جيّد).'],
    find: one(w('ma', 'però', 'tuttavia', 'eppure')),
    ex: 'È caro, ma è buono.'
  },
  {
    id: 'link-quindi', it: 'quindi, allora', level: 'A2', lens: 'linkers',
    en: ['Quindi and allora: "so"', 'Quindi, perciò and dunque give a result: piove, quindi resto a casa. Allora also means "then" or "well".'],
    ar: ['quindi وallora: «لذلك»', 'quindi وperciò وdunque تدلّ على النتيجة: piove, quindi resto a casa (إنّها تمطر، لذلك أبقى في البيت). وتعني allora أيضًا «إذن» أو «حينئذٍ».'],
    find: either(one(w('quindi', 'perciò', 'dunque', 'allora')), when(one(w('così')), (m, ws) => clauseStart(m, ws))),
    ex: 'Piove, quindi resto a casa.'
  },
  {
    id: 'link-anche-se', it: 'anche se', level: 'B1', lens: 'linkers',
    en: ['Anche se: "even though"', 'Anche se means "even if, even though" and takes the normal indicative: esco anche se piove.'],
    ar: ['anche se: «حتّى لو، مع أنّ»', 'anche se تعني «حتّى لو» أو «مع أنّ»، ويأتي بعدها الفعل بالصيغة الخبريّة العاديّة: esco anche se piove (أخرج مع أنّها تمطر).'],
    find: seq(w('anche'), w('se')),
    ex: 'Esco anche se piove.'
  },
  {
    id: 'link-siccome', it: 'siccome, dato che', level: 'B1', lens: 'linkers',
    en: ['Siccome and dato che: "since"', 'Siccome, dato che, visto che and poiché give a reason, usually at the start: siccome era tardi, siamo tornati.'],
    ar: ['siccome وdato che: «بما أنّ»', 'siccome وdato che وvisto che وpoiché تدلّ على السبب، وتأتي غالبًا في أوّل الجملة: siccome era tardi, siamo tornati (بما أنّ الوقت كان متأخّرًا عُدنا).'],
    find: either(one(w('siccome', 'poiché')), seq(w('dato', 'visto'), w('che'))),
    ex: 'Siccome era tardi, siamo tornati a casa.'
  },
  {
    id: 'link-invece', it: 'invece', level: 'A2', lens: 'linkers',
    en: ['Invece: "instead, on the other hand"', 'Invece marks a contrast: io prendo il tè, lui invece il caffè. Invece di + infinitive means "instead of ‑ing".'],
    ar: ['invece: «بدلًا من ذلك، أمّا»', 'تدلّ invece على المقابلة: io prendo il tè, lui invece il caffè (آخذ الشاي، أمّا هو فالقهوة). وinvece di مع المصدر تعني «بدلًا من أن».'],
    find: one(w('invece')),
    ex: 'Io prendo il tè, lui invece prende il caffè.'
  },
  {
    id: 'link-appena', it: 'appena (non appena)', level: 'B1', lens: 'linkers',
    en: ['(Non) appena: "as soon as"', 'At the start of a clause, appena or non appena means "as soon as": appena arrivo, ti scrivo.'],
    ar: ['(non) appena: «حالما»', 'إذا جاءت appena أو non appena في أوّل الجملة دلّت على «حالما، ما إن»: appena arrivo, ti scrivo (حالما أصل أكتب لك).'],
    find: when(seq(w('appena'), { skip: CLITICS, max: 1 }, or(FINITE, w(...ESSERE_PRES, ...AVERE_PRES))), (m, ws) => m[0] === 0 || ['non', 'e', 'ma'].includes(prev(m, ws)!.low) || /[,;]\s*$/.test(ws[0]!.sent.slice(0, ws[m[0]!]!.start))),
    ex: 'Appena arrivo, ti scrivo.'
  },
  {
    id: 'link-che-conj', it: 'che (congiunzione)', level: 'A2', lens: 'linkers',
    en: ['Che: "that" after say, know, see', 'After verbs like dire, sapere and vedere, che means "that" and can\'t be left out: so che è vero (I know that it\'s true).'],
    ar: ['che بمعنى «أنّ»', 'بعد أفعال مثل dire وsapere وvedere تعني che «أنّ»، ولا يجوز حذفها: so che è vero (أعرف أنّه صحيح).'],
    find: seq(and(v('dire', 'sapere', 'sentire', 'leggere', 'scrivere', 'raccontare', 'spiegare', 'rispondere', 'vedere', 'capire', 'scoprire', 'promettere', 'ricordare', 'accorgersi', 'notare', 'annunciare'), not(INF)), { skip: or(CLITICS, ADV_MID), max: 2 }, w('che')),
    ex: 'Marco dice che il caffè è buono.'
  },
  {
    id: 'link-sequence', it: 'prima, poi, alla fine', level: 'A1', lens: 'linkers',
    en: ['Poi and alla fine: telling events in order', 'Prima (first), poi (then), dopo (afterwards), alla fine (in the end) put events in order.'],
    ar: ['poi وalla fine لترتيب الأحداث', 'prima (أوّلًا)، poi (ثمّ)، dopo (بعد ذلك)، alla fine (في النهاية) تُرتّب الأحداث.'],
    find: either(one(w('poi', 'infine', 'finalmente')), seq(w('alla'), w('fine')), seq(w('prima'), w('di'), w('tutto'))),
    ex: 'Prima beve il caffè, poi legge il giornale.'
  },
  {
    id: 'link-markers', it: 'infatti, cioè, comunque', level: 'B1', lens: 'linkers',
    en: ['Infatti, cioè, comunque', 'Infatti (indeed, in fact) confirms; cioè (that is) explains; comunque (anyway, however) moves on.'],
    ar: ['infatti وcioè وcomunque', 'infatti (وبالفعل) تؤكّد ما سبق، وcioè (أي) تشرح، وcomunque (على أيّ حال) تنتقل إلى ما بعده.'],
    find: one(w('infatti', 'cioè', 'comunque', 'insomma', 'ovvero', 'inoltre', 'intanto', 'purtroppo', 'magari')),
    ex: 'Era stanco, infatti è andato a letto presto.'
  },
  {
    id: 'link-finche', it: 'finché', level: 'B1', lens: 'linkers',
    en: ['Finché: "until, as long as"', 'Finché means "as long as", and with non "until": aspetto finché (non) arrivi (I\'ll wait until you arrive).'],
    ar: ['finché: «ما دام، حتّى»', 'finché تعني «ما دام»، ومع non تعني «حتّى»: aspetto finché (non) arrivi (أنتظر حتّى تصل).'],
    find: either(one(w('finché')), seq(w('fino'), w('a'), w('quando'))),
    ex: 'Aspetto finché non arrivi.'
  },
  {
    id: 'link-se-whether', it: 'se (whether)', level: 'B1', lens: 'linkers',
    en: ['Se: "whether"', 'After non so, chiedere or vedere, se means "whether": non so se viene (I don\'t know whether he\'s coming).'],
    ar: ['se بمعنى «إن كان»', 'بعد non so وchiedere وvedere تعني se «إن كان، هل»: non so se viene (لا أعرف إن كان سيأتي).'],
    find: seq(and(v('sapere', 'chiedere', 'domandare', 'chiedersi', 'vedere', 'capire', 'decidere', 'ricordare'), not(INF)), { skip: or(CLITICS, ADV_MID), max: 1 }, w('se')),
    ex: 'Non so se Marco viene.'
  }
];

// ---- helpers used in the table above ----

function daPerson(): M {
  const person = or(
    (t: GTok) => /^\p{Lu}/u.test(t.text) && !CITIES.includes(t.text) && !COUNTRIES.includes(t.text),
    w('me', 'te', 'lui', 'lei', 'noi', 'voi', 'loro', 'nonna', 'nonno', 'zia', 'zio', 'medico', 'dottore', 'dottoressa', 'dentista', 'amici', 'amico', 'amica', 'mamma', 'papà', 'genitori', 'parrucchiere', 'barbiere', 'meccanico', 'vicini', 'vicino', 'vicina', 'nonni', 'cugini', 'avvocato', 'macellaio', 'fornaio', 'panettiere', 'farmacista', 'sarto', 'Marco', 'Anna')
  );
  return person;
}

function aPerson(): M {
  return (t) => t.low === 'a' || PREP_ART.a.includes(t.low);
}

/** Verbs used reflexively with si and ci (si sveglia, ci vediamo). */
const REFLEXIVE = new Set([
  'svegliare', 'alzare', 'chiamare', 'lavare', 'vestire', 'sedere', 'fermare', 'sentire', 'trovare', 'preparare', 'riposare', 'divertire', 'annoiare',
  'arrabbiare', 'preoccupare', 'ricordare', 'dimenticare', 'innamorare', 'sposare', 'trasferire', 'perdere', 'rendere', 'accorgere', 'girare', 'avvicinare',
  'allontanare', 'mettere', 'vedere', 'conoscere', 'incontrare', 'salutare', 'baciare', 'abbracciare', 'parlare', 'scusare', 'stupire', 'spaventare',
  'pettinare', 'truccare', 'fidare', 'occupare', 'laureare', 'iscrivere', 'abituare', 'appoggiare', 'nascondere', 'voltare', 'affacciare', 'addormentare',
  'sentire', 'sbagliare', 'chiedere', 'domandare', 'muovere', 'aprire', 'chiudere', 'riempire', 'rompere', 'asciugare', 'calmare', 'tranquillizzare'
]);

export { both };
