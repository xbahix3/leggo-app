import { TopBar } from '../../ui/TopBar';
import { useT } from '../../app/i18n';

/** Data sources and licences (F-ST, ROADMAP M9 keeps this page current). */
const ENTRIES: { name: string; what: { en: string; ar: string }; licence: string }[] = [
  { name: 'Leggo starter stories', what: { en: '8 graded stories, translations and notes, written for Leggo.', ar: 'ثماني قصصٍ متدرّجة مع ترجماتها وملاحظاتها، كُتبت لليغّو.' }, licence: 'Original work, part of Leggo' },
  { name: 'Leggo starter dictionary', what: { en: 'About 450 core words with English and fusha glosses, written for Leggo.', ar: 'نحو ٤٥٠ كلمةً أساسيّة مع معانيها بالإنجليزيّة والفصحى، كُتبت لليغّو.' }, licence: 'Original work, part of Leggo' },
  { name: 'Literata, Inter, Fraunces, Figtree, Newsreader, Space Grotesk, Noto Naskh Arabic', what: { en: 'Typefaces for the three looks and for Arabic.', ar: 'الخطوط المستخدمة في المظاهر الثلاثة وفي العربيّة.' }, licence: 'SIL Open Font License 1.1' },
  { name: 'ts-fsrs', what: { en: 'Review scheduling (FSRS).', ar: 'جدولة المراجعة (FSRS).' }, licence: 'MIT' },
  { name: 'Dexie', what: { en: 'Storage on your device (IndexedDB).', ar: 'التخزين على جهازك (IndexedDB).' }, licence: 'Apache-2.0' },
  { name: 'React, React Router, Zustand, fflate, MiniSearch, Workbox', what: { en: 'App framework, backup files and offline support.', ar: 'إطار التطبيق وملفّات النسخ الاحتياطيّ والعمل دون اتّصال.' }, licence: 'MIT' },
  { name: 'System voice', what: { en: 'Your device’s own Italian voice, used for instant playback. Nothing is sent anywhere.', ar: 'صوت جهازك الإيطاليّ، يُستخدم للتشغيل الفوريّ. لا يُرسَل شيءٌ إلى أيّ مكان.' }, licence: 'Provided by your device' }
];

export function SourcesPage() {
  const t = useT();
  return (
    <>
      <TopBar title={t('sources')} fallback="/settings" />
      <main className="page" style={{ paddingTop: 8 }}>
        <p className="muted" style={{ margin: '4px 4px 14px' }}>{t('privacy')}</p>
        <div className="list">
          {ENTRIES.map((e) => (
            <SourceRow key={e.name} {...e} />
          ))}
        </div>
      </main>
    </>
  );
}

function SourceRow({ name, what, licence }: (typeof ENTRIES)[number]) {
  const lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  return (
    <div className="licence">
      <h3>{name}</h3>
      <p lang={lang}>{what[lang]}</p>
      <p>{licence}</p>
    </div>
  );
}
