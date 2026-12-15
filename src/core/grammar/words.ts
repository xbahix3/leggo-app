import { and, any, ends, head, lem, not, or, pos, tag, w, type M } from './engine';

/** Word lists and shared matchers for the grammar patterns. */

const conj = (stems: string[], endings: string[]) => stems.flatMap((s) => endings.map((e) => s + e));

export const AVERE_PRES = ['ho', 'hai', 'ha', 'abbiamo', 'avete', 'hanno'];
export const AVERE_IMPF = ['avevo', 'avevi', 'aveva', 'avevamo', 'avevate', 'avevano'];
export const AVERE_FUT = ['avrò', 'avrai', 'avrà', 'avremo', 'avrete', 'avranno'];
export const AVERE_COND = ['avrei', 'avresti', 'avrebbe', 'avremmo', 'avreste', 'avrebbero'];
export const ESSERE_PRES = ['sono', 'sei', 'è', 'siamo', 'siete'];
export const ESSERE_IMPF = ['ero', 'eri', 'era', 'eravamo', 'eravate', 'erano'];
export const ESSERE_FUT = ['sarò', 'sarai', 'sarà', 'saremo', 'sarete', 'saranno'];
export const ESSERE_COND = ['sarei', 'saresti', 'sarebbe', 'saremmo', 'sareste', 'sarebbero'];
export const ESSERE_SUBJ = ['sia', 'siamo', 'siate', 'siano'];
export const AVERE_SUBJ = ['abbia', 'abbiate', 'abbiano'];
export const STARE = ['sto', 'stai', 'sta', 'stiamo', 'state', 'stanno', 'stavo', 'stavi', 'stava', 'stavamo', 'stavate', 'stavano', 'starò', 'starà', 'starai', 'staremo', 'staranno', 'stia', 'stiano', 'stessi', 'stesse'];

/** "l'ho", "l'abbiamo": the auxiliary with an elided pronoun. */
const ELIDED_AVERE = AVERE_PRES.flatMap((f) => ["l'" + f, "gliel'" + f]);
export const avere = (...forms: string[][]) => w(...forms.flat(), ...(forms.includes(AVERE_PRES) ? ELIDED_AVERE : []));

const FUT_STEMS = ['sar', 'avr', 'andr', 'far', 'verr', 'potr', 'dovr', 'vorr', 'sapr', 'vedr', 'star', 'dar', 'dir', 'berr', 'terr', 'rimarr', 'vivr', 'morr', 'cadr', 'parr', 'otterr', 'manterr', 'tradurr', 'porr'];
export const FUTURE_IRR = conj(FUT_STEMS, ['ò', 'ai', 'à', 'emo', 'ete', 'anno']);
export const COND_IRR = conj(FUT_STEMS, ['ei', 'esti', 'ebbe', 'emmo', 'este', 'ebbero']);

export const SUBJ_IRR = [
  ...ESSERE_SUBJ.filter((f) => f !== 'siamo'),
  ...AVERE_SUBJ,
  ...conj(['vad', 'facci', 'veng', 'poss', 'debb', 'vogli', 'sappi', 'sti', 'dic', 'di', 'esc', 'teng', 'rimang', 'scelg', 'piacci', 'bev', 'sappi'], ['a', 'ano'])
];
export const PAST_SUBJ_IRR = conj(['foss', 'avess', 'facess', 'stess', 'dess', 'dicess', 'bevess', 'poness', 'traducess'], ['i', 'e', 'imo', 'ero']).concat(['foste', 'aveste', 'faceste', 'steste', 'deste', 'diceste']);

export const IMPF_IRR = [...ESSERE_IMPF, ...AVERE_IMPF, ...conj(['fac', 'dic', 'bev', 'pon', 'traduc'], ['evo', 'evi', 'eva', 'evamo', 'evate', 'evano'])];

export const REMOTO_IRR = [
  'fu', 'fui', 'furono', 'fosti', 'fummo', 'ebbi', 'ebbe', 'ebbero', 'feci', 'fece', 'fecero', 'dissi', 'disse', 'dissero', 'venni', 'venne', 'vennero',
  'vidi', 'vide', 'videro', 'presi', 'prese', 'presero', 'misi', 'mise', 'misero', 'scrissi', 'scrisse', 'scrissero', 'risposi', 'rispose', 'risposero',
  'chiesi', 'chiese', 'chiesero', 'nacqui', 'nacque', 'nacquero', 'volli', 'volle', 'vollero', 'seppi', 'seppe', 'seppero', 'stetti', 'stette', 'stettero',
  'diedi', 'diede', 'diedero', 'lessi', 'lesse', 'lessero', 'rimasi', 'rimase', 'rimasero', 'decisi', 'decise', 'decisero', 'scesi', 'scese', 'scesero',
  'vinse', 'vinsero', 'persi', 'perse', 'persero', 'pianse', 'piansero', 'rise', 'risero', 'conobbi', 'conobbe', 'conobbero', 'crebbe', 'crebbero',
  'caddi', 'cadde', 'caddero', 'tenni', 'tenne', 'tennero', 'bevvi', 'bevve', 'bevvero', 'ruppe', 'ruppero', 'nascose', 'accese', 'spense', 'giunse',
  'giunsero', 'raggiunse', 'corse', 'corsero', 'aprì', 'apparve', 'scelse', 'scelsero', 'sorrise', 'mosse', 'chiuse', 'chiusero', 'morì', 'uscì', 'piacque'
];

const pp = (stems: string[]) => conj(stems, ['o', 'a', 'i', 'e']);
/** Participles the inflection tables do not build. */
export const IRREG_PP = pp([
  'fatt', 'dett', 'pres', 'mess', 'vist', 'venut', 'stat', 'scritt', 'lett', 'apert', 'chius', 'rimast', 'nat', 'mort', 'cors', 'chiest', 'rispost',
  'vissut', 'scelt', 'acces', 'spes', 'pers', 'sces', 'success', 'bevut', 'vint', 'offert', 'soffert', 'copert', 'scopert', 'decis',
  'divis', 'uccis', 'rott', 'tradott', 'prodott', 'condott', 'ridott', 'moss', 'promess', 'permess', 'ammess', 'sorris', 'piant', 'spent',
  'spint', 'dipint', 'strett', 'tolt', 'raccolt', 'accolt', 'sciolt', 'risolt', 'pars', 'appars', 'scompars', 'giunt', 'aggiunt', 'raggiunt', 'nascost',
  'post', 'propost', 'compost', 'espost', 'impost', 'ottenut', 'tenut', 'mantenut', 'contenut', 'sostenut', 'piaciut', 'conosciut', 'cresciut', 'avut',
  'discuss', 'espress', 'success', 'accadut', 'cadut', 'sedut', 'appartenut', 'riconosciut', 'risolt', 'ris', 'vissut'
]);

export const PP: M = or(tag(/past participle/), w(...IRREG_PP));

/** Verbs that build their past with essere. */
export const ESSERE_VERBS = [
  'andare', 'venire', 'arrivare', 'partire', 'uscire', 'entrare', 'tornare', 'ritornare', 'restare', 'rimanere', 'stare', 'essere', 'nascere', 'morire',
  'diventare', 'succedere', 'cadere', 'salire', 'scendere', 'piacere', 'sembrare', 'riuscire', 'costare', 'durare', 'crescere', 'accadere', 'apparire',
  'scomparire', 'sparire', 'fuggire', 'scappare', 'bastare', 'mancare', 'guarire', 'svenire', 'invecchiare', 'dimagrire', 'ingrassare', 'capitare'
];
const ESSERE_PP_IRR = pp(['venut', 'stat', 'rimast', 'nat', 'mort', 'sces', 'success', 'piaciut', 'cresciut', 'pars', 'appars', 'scompars', 'accadut', 'cadut', 'vissut']);
export const PP_ESSERE: M = or(and(tag(/past participle/), lem(...ESSERE_VERBS)), w(...ESSERE_PP_IRR));
export const PP_AVERE: M = and(PP, not(w('successo', 'stato', 'stata', 'stati', 'state', 'nato', 'nata', 'morto', 'morta')));
/** A participle of a verb that does not take essere: the reflexive and passive participles. */
export const PP_OTHER: M = and(PP, not(PP_ESSERE));

export const INF: M = (t) =>
  t.cands.some((c) => c.lemma.pos === 'v' && (/^infinitive/.test(c.tag) || (c.tag === 'base form' && c.lemma.lemma === t.key))) ||
  // vederla, prenderlo: the infinitive lost its -e before the pronoun
  (t.parts.length > 1 && /[aei]r$/.test(t.parts[0]!) && t.cands.some((c) => c.lemma.pos === 'v'));
export const GERUND: M = tag(/gerund/);
const FUNCTION_POS = new Set(['art', 'prep', 'conj', 'pron', 'det', 'part']);
/** Every reading is a verb: safe after words that could also be articles (la, lo, gli). */
export const VERB_ONLY: M = (t) => t.cands.length > 0 && t.cands.every((c) => c.lemma.pos === 'v');
/** A verb reading and no reading as a small grammar word (nouns with the same spelling are allowed: guarda, arrivo). */
export const VERB: M = (t) => t.cands.some((c) => c.lemma.pos === 'v') && !t.cands.some((c) => FUNCTION_POS.has(c.lemma.pos));
const FINITE_TAG = /^(present|imperfect|future|conditional|subjunctive|past subjunctive|simple past|imperative|listed form)/;
const finiteReading: M = (t) => t.cands.some((c) => c.lemma.pos === 'v' && FINITE_TAG.test(c.tag) && !(c.tag === 'listed form' && /(t[oaie]|ndo)$/.test(t.low)));
/** A conjugated verb (not an infinitive, gerund or participle). */
export const FINITE: M = (t) => VERB(t) && finiteReading(t) && !INF(t) && !GERUND(t) && !PP(t);
export const FINITE_ONLY: M = (t) => VERB_ONLY(t) && FINITE(t);
export const SUBJ: M = or(tag(/^subjunctive/), w(...SUBJ_IRR));
export const PAST_SUBJ: M = or(tag(/^past subjunctive/), w(...PAST_SUBJ_IRR));
export const ANY_SUBJ: M = or(SUBJ, PAST_SUBJ);
const unknown: M = (t) => t.cands.length === 0;
export const COND: M = or(tag(/^conditional/), w(...COND_IRR), and(unknown, (t) => /[ei]r(ei|esti|ebbe|emmo|este|ebbero)$/.test(t.low)));
export const FUTURE_GUESS: M = and(unknown, (t) => /[ei]r(ò|à|emo|ete|anno)$/.test(t.low) && t.low.length > 5);

export const CLITIC = ['mi', 'ti', 'ci', 'vi', 'si', 'lo', 'la', 'li', 'le', 'gli', 'ne', 'me', 'te', 'ce', 've', 'se', 'glielo', 'gliela', 'glieli', 'gliele', 'gliene'];
export const CLITICS: M = w(...CLITIC);
export const ADV_MID: M = w('già', 'mai', 'ancora', 'appena', 'sempre', 'anche', 'più', 'proprio', 'poi', 'subito', 'bene', 'male', 'molto', 'tanto', 'finalmente', 'davvero', 'forse', 'solo', 'soltanto', 'quasi', 'spesso', 'certamente', 'sicuramente', 'veramente', 'tutto', 'tutti');

export const NUMBER_WORDS = ['due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'venti', 'trenta', 'quaranta', 'cinquanta', 'cento', 'mille'];
export const NUM: M = or((t) => /^\d+$/.test(t.low), w(...NUMBER_WORDS), w('un', 'una', 'uno'));
export const HOUR: M = or((t) => /^\d{1,2}$/.test(t.low), w('due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove', 'venti', 'ventuno', 'ventidue', 'ventitré', 'ventiquattro'));

export const DEF_ART = ['il', 'lo', 'la', 'i', 'gli', 'le'];
export const ART: M = or(w(...DEF_ART, 'un', 'uno', 'una'), head("l'", "un'"));
export const NOUN: M = pos('n');
export const NOUNISH: M = or(pos('n'), and(head("l'", "un'", "dell'", "all'", "nell'", "dall'", "sull'"), pos('n')));
export const ADJ: M = pos('adj');

export const PREP_ART = {
  a: ['al', 'allo', 'alla', 'ai', 'agli', 'alle'],
  di: ['del', 'dello', 'della', 'dei', 'degli', 'delle'],
  da: ['dal', 'dallo', 'dalla', 'dai', 'dagli', 'dalle'],
  in: ['nel', 'nello', 'nella', 'nei', 'negli', 'nelle'],
  su: ['sul', 'sullo', 'sulla', 'sui', 'sugli', 'sulle']
};

export const FAMILY = ['padre', 'madre', 'fratello', 'sorella', 'figlio', 'figlia', 'marito', 'moglie', 'nonno', 'nonna', 'zio', 'zia', 'cugino', 'cugina', 'nipote', 'suocero', 'suocera', 'cognato', 'cognata'];
export const POSS = ['mio', 'mia', 'miei', 'mie', 'tuo', 'tua', 'tuoi', 'tue', 'suo', 'sua', 'suoi', 'sue', 'nostro', 'nostra', 'nostri', 'nostre', 'vostro', 'vostra', 'vostri', 'vostre'];
export const CITIES = ['Roma', 'Milano', 'Napoli', 'Venezia', 'Firenze', 'Torino', 'Palermo', 'Bologna', 'Genova', 'Cremona', 'Parigi', 'Londra', 'Madrid', 'Berlino', 'Tunisi', 'Beirut', 'Damasco', 'Bari', 'Verona', 'Pisa', 'Siena', 'Catania', 'Trieste', 'Amman', 'Baghdad', 'Algeri', 'Rabat', 'Casablanca', 'Alessandria', 'Dubai', 'Doha', 'Riad'];
export const COUNTRIES = ['Italia', 'Francia', 'Spagna', 'Germania', 'Inghilterra', 'America', 'Egitto', 'Marocco', 'Siria', 'Libano', 'Tunisia', 'Grecia', 'Svizzera', 'Austria', 'Cina', 'Giappone', 'Sicilia', 'Toscana', 'Puglia', 'Sardegna', 'Lombardia', 'Campania', 'Africa', 'Europa', 'Asia', 'Giordania', 'Iraq', 'Algeria', 'Libia', 'Arabia', 'Turchia', 'Calabria', 'Veneto', 'Liguria', 'Umbria'];
export const isCity: M = (t) => CITIES.includes(t.text);
export const isCountry: M = (t) => COUNTRIES.includes(t.text);
export const TIME_UNIT = ['anni', 'anno', 'mesi', 'mese', 'giorni', 'giorno', 'settimane', 'settimana', 'ore', 'minuti', 'minuto', 'secondi', 'secoli', 'tempo', 'decenni', 'ora'];
export const DAYS = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** Person of a verb reading, from its tag. */
export const person = (p: 'I' | 'you' | 'he/she' | 'we' | 'you (plural)' | 'they'): M => {
  const rx = new RegExp(`, ${p.replace(/[()/]/g, (c) => '\\' + c)}$`);
  return tag(rx);
};

/** The mark that closes the clause a word stands in: a question inside quotes ends at its own "?". */
const closer = (t: { sent: string; end?: number }) => {
  if (t.end === undefined) return /([.!?])\s*["»”]?\s*$/.exec(t.sent)?.[1];
  return /[.!?]/.exec(t.sent.slice(t.end))?.[0];
};
export const question = (t: { sent: string; end?: number }) => closer(t) === '?';
export const exclaim = (t: { sent: string; end?: number }) => closer(t) === '!';

export { any, ends };
