import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import type { Sentence } from '../../core/doc/model';
import { playSentence, stopSentence } from '../../core/audio/sentenceAudio';
import { compareDictation } from '../../core/memory/dictation';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toastStore';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import './practise.css';

type Mode = 'dictation' | 'shadowing';

/** Dictation and shadowing with your saved sentences (F-ME-03). Nothing is scored or stored. */
export function PractisePage() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const [mode, setMode] = useState<Mode>('dictation');
  const [index, setIndex] = useState(0);
  const sentences = useLiveQuery(async () => {
    const items = await db.items.where('type').equals('sentence').filter((i) => !i.deletedAt).toArray();
    const rows = await db.sentences.bulkGet(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((i) => i.sentenceId));
    return rows.filter((s): s is Sentence => Boolean(s));
  }, []);
  useEffect(() => stopSentence, []);

  const sentence = sentences?.length ? sentences[index % sentences.length] : undefined;
  const play = (rate = 1) => sentence && void playSentence(sentence, rate).catch(() => toast(t('noVoice')));
  const next = () => {
    stopSentence();
    setIndex((i) => i + 1);
  };

  return (
    <>
      <TopBar fallback="/words" title={t('practise')} />
      <main className="page" style={{ paddingTop: 8 }}>
        <div className="segmented" role="radiogroup" aria-label={t('practise')}>
          {(['dictation', 'shadowing'] as Mode[]).map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
              {t(m)}
            </button>
          ))}
        </div>
        {!sentences ? null : !sentence ? (
          <div className="empty">
            <Icon name="wave" size={36} />
            <p>{t('practiseEmpty')}</p>
          </div>
        ) : mode === 'dictation' ? (
          <Dictation key={`d-${sentence.id}`} sentence={sentence} play={play} next={next} />
        ) : (
          <Shadowing key={`s-${sentence.id}`} sentence={sentence} play={play} next={next} />
        )}
      </main>
    </>
  );
}

interface PartProps {
  sentence: Sentence;
  play: (rate?: number) => void;
  next: () => void;
}

function Listen({ play }: { play: PartProps['play'] }) {
  const t = useT();
  return (
    <div className="practise-listen">
      <button className="btn btn-primary" onClick={() => play()}>
        <Icon name="play" size={18} /> {t('playSentence')}
      </button>
      <button className="btn" onClick={() => play(0.7)}>
        <Icon name="replay" size={18} /> {t('slower')}
      </button>
    </div>
  );
}

function Dictation({ sentence, play, next }: PartProps) {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const result = checked ? compareDictation(sentence.text, typed) : null;
  const translation = lang === 'ar' ? sentence.ar : sentence.en;

  return (
    <section className="card practise-card">
      <p className="caption">{t('dictationHint')}</p>
      <Listen play={play} />
      <label className="practise-field">
        <span className="caption">{t('typeWhatYouHear')}</span>
        <textarea lang="it" dir="ltr" rows={3} value={typed} autoCapitalize="sentences" spellCheck={false} onChange={(e) => { setTyped(e.target.value); setChecked(false); }} />
      </label>
      {result ? (
        <div className="dictation-result" aria-live="polite">
          <p className="it" lang="it" dir="ltr">
            {result.words.map((w, i) => (
              <span key={i} className={w.ok ? 'heard' : 'missed'}>{w.text}{' '}</span>
            ))}
          </p>
          {translation ? <p className="caption" lang={lang}>{translation}</p> : null}
          <p className="caption">{result.words.every((w) => w.ok) && !result.extra.length ? t('allHeard') : t('missedWords')}</p>
          {result.extra.length ? (
            <p className="caption">
              {t('extraWords')}: <span lang="it" dir="ltr">{result.extra.join(' ')}</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="practise-actions">
        {result ? (
          <button className="btn btn-primary" onClick={next}>{t('nextSentence')}</button>
        ) : (
          <button className="btn btn-primary" disabled={!typed.trim()} onClick={() => setChecked(true)}>{t('check')}</button>
        )}
      </div>
    </section>
  );
}

function Shadowing({ sentence, play, next }: PartProps) {
  const t = useT();
  const toast = useToast((s) => s.show);
  const lang = useSettings((s) => s.uiLang);
  const [recording, setRecording] = useState(false);
  const [mine, setMine] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const supported = typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => () => {
    recorder.current?.stream.getTracks().forEach((tr) => tr.stop());
    if (mine) URL.revokeObjectURL(mine);
  }, [mine]);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setMine(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })));
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      toast(t('noMic'));
    }
  };
  const stop = () => {
    recorder.current?.stop();
    setRecording(false);
  };

  return (
    <section className="card practise-card">
      <p className="caption">{t('shadowHint')}</p>
      <p className="practise-text it" lang="it" dir="ltr">{sentence.text}</p>
      <p className="caption" lang={lang}>{lang === 'ar' ? sentence.ar : sentence.en}</p>
      <Listen play={play} />
      {supported ? (
        <div className="practise-listen">
          {recording ? (
            <button className="btn btn-primary" onClick={stop}><Icon name="pause" size={18} /> {t('stopRecording')}</button>
          ) : (
            <button className="btn" onClick={() => void start()}><Icon name="wave" size={18} /> {t('record')}</button>
          )}
          <button className="btn" disabled={!mine || recording} onClick={() => mine && void new Audio(mine).play()}>
            <Icon name="speaker" size={18} /> {t('playMine')}
          </button>
        </div>
      ) : (
        <p className="caption">{t('noMic')}</p>
      )}
      <p className="caption">{t('micStays')}</p>
      <div className="practise-actions">
        <button className="btn" onClick={next}>{t('nextSentence')}</button>
      </div>
    </section>
  );
}
