import { TopBar } from '../../ui/TopBar';
import { useT } from '../../app/i18n';

/** Data sources and licences (F-ST, ROADMAP M9 keeps this page current). */
const ENTRIES: { name: string; what: { en: string; ar: string }; licence: string }[] = [
  { name: 'Leggo starter stories', what: { en: '8 graded stories, easier retellings of six of them, translations, notes and grammar notes, written for Leggo.', ar: 'ثماني قصصٍ متدرّجة، وروايات أسهل لستٍّ منها، مع ترجماتها وملاحظاتها وملاحظات القواعد، كُتبت لليغّو.' }, licence: 'Original work, part of Leggo' },
  { name: 'Leggo starter dictionary', what: { en: 'About 450 core words with English and fusha glosses, written for Leggo.', ar: 'نحو ٤٥٠ كلمةً أساسيّة مع معانيها بالإنجليزيّة والفصحى، كُتبت لليغّو.' }, licence: 'Original work, part of Leggo' },
  { name: 'Wiktionary, through Kaikki.org (wiktextract by Tatu Ylonen)', what: { en: 'English meanings and word forms for about 15,000 Italian words, used where the starter dictionary has no entry. Changed: shortened to two meanings per word.', ar: 'معاني الكلمات بالإنجليزيّة وصيغها لنحو ١٥ ألف كلمة إيطاليّة، تُستخدم حين لا يضمّ قاموس البداية الكلمة. التعديل: اختُصرت إلى معنيين لكلّ كلمة.' }, licence: 'CC BY-SA 4.0 and GFDL' },
  { name: 'FrequencyWords (Hermit Dave, from OpenSubtitles 2018)', what: { en: 'Word frequencies, used to choose which words go in the dictionary pack.', ar: 'تواتر الكلمات، ويُستخدم لاختيار الكلمات التي تدخل حزمة القاموس.' }, licence: 'CC BY-SA 4.0' },
  { name: 'Literata, Inter, Fraunces, Figtree, Newsreader, Space Grotesk, Noto Sans Arabic', what: { en: 'Typefaces for the three looks and for Arabic.', ar: 'الخطوط المستخدمة في المظاهر الثلاثة وفي العربيّة.' }, licence: 'SIL Open Font License 1.1' },
  { name: 'ts-fsrs', what: { en: 'Review scheduling (FSRS).', ar: 'جدولة المراجعة (FSRS).' }, licence: 'MIT' },
  { name: 'Dexie and dexie-react-hooks', what: { en: 'Storage on your device (IndexedDB).', ar: 'التخزين على جهازك (IndexedDB).' }, licence: 'Apache-2.0' },
  { name: 'React, React Router, Zustand, fflate, MiniSearch, Workbox', what: { en: 'App framework, backup files and offline support.', ar: 'إطار التطبيق وملفّات النسخ الاحتياطيّ والعمل دون اتّصال.' }, licence: 'MIT' },
  { name: 'Piper with the voice Paola (it_IT, medium)', what: { en: 'Narration of the starter stories, made in advance on a build computer, and the voice that reads your own books on your phone if you download it (from Hugging Face, about 63 MB).', ar: 'قراءة قصص البداية، أُعِدّت مسبقًا على حاسوب البناء، والصوت الذي يقرأ كتبك على هاتفك إن نزّلته (من Hugging Face، نحو ٦٣ ميغابايت).' }, licence: 'Voice recordings: CC0 1.0 (OHF voice datasets); base model: Hi-Fi TTS reader 92, CC BY 4.0; Piper: MIT' },
  { name: 'ONNX Runtime Web', what: { en: 'Runs the Paola voice and the translation model on your phone (WebAssembly). Downloaded with either.', ar: 'يشغّل صوت باولا ونموذج الترجمة على هاتفك (WebAssembly)، ويُنزَّل مع أيٍّ منهما.' }, licence: 'MIT' },
  { name: 'eSpeak NG', what: { en: 'Pronunciations for about 28,000 Italian words, made once on a build computer with Piper’s phonemizer. Only the word list ships with Leggo; eSpeak NG itself isn’t part of the app.', ar: 'نطق نحو ٢٨ ألف كلمةٍ إيطاليّة، أُعِدّ مرّةً واحدة على حاسوب البناء بمحلِّل الأصوات في Piper. لا يُرفَق بليغّو إلّا قائمة الكلمات، وليس eSpeak NG نفسه جزءًا من التطبيق.' }, licence: 'Program: GPL-3.0 (not distributed); word list: generated data' },
  { name: 'Opus-MT Italian to English (Helsinki-NLP), ONNX conversion by Xenova', what: { en: 'Translates sentences of your own books into English on your phone, only when you ask and only if you download it (from Hugging Face, about 130 MB). Nothing is sent anywhere.', ar: 'يترجم جمل كتبك إلى الإنجليزية على هاتفك، عندما تطلب ذلك فقط وإن نزّلته (من Hugging Face، نحو ١٣٠ ميغابايت). لا يُرسَل شيءٌ إلى أيّ مكان.' }, licence: 'CC BY 4.0' },
  { name: 'Tokenizers.js (Hugging Face)', what: { en: 'Splits sentences into the pieces the translation model reads.', ar: 'يقسّم الجمل إلى الأجزاء التي يقرؤها نموذج الترجمة.' }, licence: 'Apache-2.0' },
  { name: 'PDF.js (Mozilla)', what: { en: 'Reads the text of PDF files you import, on your phone.', ar: 'يقرأ نصّ ملفّات PDF التي تستوردها، على هاتفك.' }, licence: 'Apache-2.0' },
  { name: 'Tesseract.js and Tesseract (with the Italian “best” model)', what: { en: 'Reads text from photos of pages, on your phone. Downloaded once, about 6 MB, only if you import photos.', ar: 'يقرأ النصّ من صور الصفحات، على هاتفك، ويُنزَّل مرّةً واحدة (نحو ٦ ميغابايت) إن استوردت صورًا فقط.' }, licence: 'Apache-2.0' },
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
