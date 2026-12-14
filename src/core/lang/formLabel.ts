import type { UiLang } from '../../app/settings';

/** Fusha labels for the grammar tags the inflection tables produce (inflect.ts). */
const AR: Record<string, string> = {
  'base form': 'الصيغة الأساسيّة',
  'listed form': 'صيغة مُدرَجة',
  name: 'اسم علم',
  singular: 'مفرد',
  plural: 'جمع',
  invariable: 'لا يتغيّر',
  'masculine singular': 'مفرد مذكّر',
  'feminine singular': 'مفرد مؤنّث',
  'masculine plural': 'جمع مذكّر',
  'feminine plural': 'جمع مؤنّث',
  'very (superlative)': 'صيغة المبالغة (جدًّا)',
  infinitive: 'المصدر',
  'infinitive (reflexive)': 'المصدر (انعكاسيّ)',
  'gerund (-ing)': 'صيغة الاستمرار (gerundio)',
  'past participle': 'اسم المفعول (participio)',
  present: 'المضارع',
  'simple past': 'الماضي البسيط',
  imperfect: 'الماضي الاستمراريّ',
  future: 'المستقبل',
  conditional: 'الشرطيّ',
  subjunctive: 'صيغة الاحتمال (congiuntivo)',
  'past subjunctive': 'صيغة الاحتمال الماضية',
  imperative: 'الأمر',
  I: 'أنا',
  you: 'أنتَ/أنتِ',
  'he/she': 'هو/هي',
  we: 'نحن',
  'you (plural)': 'أنتم',
  they: 'هم'
};

export function formLabel(tag: string, lang: UiLang): string {
  if (lang === 'en') return tag;
  if (AR[tag]) return AR[tag];
  const [tense = '', person] = tag.split(', ');
  if (person && AR[tense] && AR[person]) return `${AR[tense]}، ${AR[person]}`;
  return tag;
}
