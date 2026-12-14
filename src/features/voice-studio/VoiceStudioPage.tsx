import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { useToast } from '../../ui/toastStore';
import { db } from '../../core/store/db';
import { hasSystemVoice, speak, stopSpeaking } from '../../core/audio/speech';
import { chapterNarration, narrationBlob } from '../../core/audio/narration';
import { normaliseForSpeech } from '../../core/lang/normalise';
import { deleteLexiconEntry, lexiconFor, saveLexiconEntry } from '../../core/lang/lexicon';
import {
  DEVICE_VOICE,
  installVoice,
  isVoiceInstalled,
  removeVoice,
  speakOnDevice,
  voiceStorage,
  type VoiceStorage
} from '../../core/voice/deviceVoice';
import { trimSilence, wavBlob } from '../../core/voice/piper';
import './voice-studio.css';

type Which = 'studio' | 'phone' | 'device';
const SAMPLE = 'Marco beve il caffè in piedi, al banco, alle 8:30.';
const MB = (n: number) => (n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0);

/** Voice Studio: listen to the voices, get Paola for the phone, teach words and see storage. */
export function VoiceStudioPage() {
  const t = useT();
  const showToast = useToast((s) => s.show);
  const ownVoice = useSettings((s) => s.ownVoice);
  const setSetting = useSettings((s) => s.set);
  const [text, setText] = useState(SAMPLE);
  const [playing, setPlaying] = useState<Which | null>(null);
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [rtf, setRtf] = useState<number | null>(null);
  const [storage, setStorage] = useState<VoiceStorage | null>(null);
  const [term, setTerm] = useState('');
  const [spoken, setSpoken] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const entries = useLiveQuery(() => db.lexicon.where('scope').equals('global').sortBy('term'), []);

  const refresh = async () => {
    setInstalled(await isVoiceInstalled());
    setStorage(await voiceStorage());
  };

  useEffect(() => {
    let live = true;
    void Promise.all([isVoiceInstalled(), voiceStorage()]).then(([i, st]) => {
      if (!live) return;
      setInstalled(i);
      setStorage(st);
    });
    return () => {
      live = false;
      abort.current?.abort();
      stopSpeaking();
      audio.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  const stopAll = () => {
    stopSpeaking();
    audio.current?.pause();
    setPlaying(null);
  };

  const playBlob = (blob: Blob, from = 0, to?: number) => {
    audio.current ??= new Audio();
    const a = audio.current;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(blob);
    a.src = url.current;
    a.onended = () => setPlaying(null);
    a.ontimeupdate = () => {
      if (to !== undefined && a.currentTime >= to) {
        a.pause();
        setPlaying(null);
      }
    };
    a.onloadedmetadata = () => {
      a.currentTime = from;
      void a.play().catch(() => setPlaying(null));
    };
  };

  const listen = async (which: Which) => {
    if (playing === which) return stopAll();
    stopAll();
    setPlaying(which);
    try {
      const lexicon = await lexiconFor();
      if (which === 'phone') {
        await speak(normaliseForSpeech(text, lexicon));
        setPlaying(null);
      } else if (which === 'studio') {
        const n = await chapterNarration('starter-caffe-di-marco', 0);
        if (!n) throw new Error('no narration');
        const [first, second] = n.marks;
        playBlob(await narrationBlob(n), (first?.[1] ?? 0) / 1000, ((second ?? first)?.[2] ?? 4000) / 1000);
      } else {
        const out = await speakOnDevice(text, lexicon);
        const samples = trimSilence(out.samples, out.rate);
        setRtf(out.computeMs / ((samples.length / out.rate) * 1000));
        playBlob(wavBlob(samples, out.rate));
      }
    } catch {
      setPlaying(null);
      showToast(t('voiceError'));
    }
  };

  const download = async () => {
    abort.current = new AbortController();
    setProgress(0);
    try {
      await installVoice((loaded, total) => setProgress(Math.round((loaded / total) * 100)), abort.current.signal);
    } catch {
      showToast(t('voiceError'));
    }
    setProgress(null);
    await refresh();
  };

  const remove = async () => {
    stopAll();
    await removeVoice();
    setRtf(null);
    await refresh();
  };

  const deleteChapters = async () => {
    await db.audio.filter((a) => a.voiceId === DEVICE_VOICE.id).delete();
    await refresh();
  };

  const addWord = async () => {
    await saveLexiconEntry('global', term, spoken);
    setTerm('');
    setSpoken('');
  };

  const row = (which: Which, title: string, sub: string, action?: React.ReactNode) => (
    <div className="list-row voice-row">
      <div className="grow">
        <div className="voice-name">{title}</div>
        <div className="caption">{sub}</div>
      </div>
      {action ?? (
        <button className="icon-btn listen-btn" aria-label={`${t('listen')}: ${title}`} aria-pressed={playing === which} onClick={() => void listen(which)}>
          <Icon name={playing === which ? 'pause' : 'play'} size={20} filled />
        </button>
      )}
    </div>
  );

  return (
    <>
      <TopBar title={t('voiceStudio')} fallback="/settings" />
      <main className="page voice-studio" style={{ paddingTop: 4 }}>
        <p className="muted" style={{ margin: '4px 4px 0' }}>{t('voiceStudioIntro')}</p>

        <section className="settings-group">
          <h2>{t('trySentence')}</h2>
          <textarea className="field sample" lang="it" dir="ltr" rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('trySentence')} />
        </section>

        <section className="settings-group">
          <h2>{t('listen')}</h2>
          <div className="list">
            {row('studio', t('voiceStudioNarration'), t('voiceStudioNarrationSub'))}
            {hasSystemVoice() ? row('phone', t('voicePhone'), t('voicePhoneSub')) : null}
            {installed
              ? row('device', t('voiceDevice'), rtf !== null ? `${t('voiceDeviceReady')} ${t('voiceSpeed').replace('{s}', rtf.toFixed(2))}` : t('voiceDeviceReady'))
              : row(
                  'device',
                  t('voiceDevice'),
                  progress !== null ? t('downloading').replace('{pct}', String(progress)) : t('voiceDeviceSub').replace('{mb}', String(DEVICE_VOICE.approxMB)),
                  <button className="btn btn-small btn-primary" disabled={progress !== null || installed === null} onClick={() => void download()}>
                    <Icon name="download" size={16} /> {t('download')}
                  </button>
                )}
          </div>
          {progress !== null ? <progress className="voice-progress" max={100} value={progress} aria-label={t('downloading').replace('{pct}', String(progress))} /> : null}
        </section>

        {installed ? (
          <section className="settings-group">
            <h2>{t('ownBooksVoice')}</h2>
            <div className="segmented" role="radiogroup" aria-label={t('ownBooksVoice')}>
              <button role="radio" aria-checked={ownVoice === 'device'} onClick={() => setSetting('ownVoice', 'device')}>
                {t('voiceDevice')}
              </button>
              <button role="radio" aria-checked={ownVoice === 'system'} onClick={() => setSetting('ownVoice', 'system')}>
                {t('voicePhone')}
              </button>
            </div>
          </section>
        ) : null}

        <section className="settings-group">
          <h2>{t('pronunciation')}</h2>
          <p className="caption" style={{ margin: '0 4px 8px' }}>{t('pronunciationHelp')}</p>
          <div className="list">
            {entries?.length ? (
              entries.map((e) => (
                <div className="list-row" key={e.term}>
                  <span className="grow" lang="it">
                    <b>{e.term}</b> → {e.spoken}
                  </span>
                  <button className="icon-btn" aria-label={`${t('remove')}: ${e.term}`} onClick={() => void deleteLexiconEntry('global', e.term)}>
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              ))
            ) : (
              <div className="list-row caption">{t('noPronunciations')}</div>
            )}
            <form
              className="list-row lexicon-add"
              onSubmit={(e) => {
                e.preventDefault();
                void addWord();
              }}
            >
              <input className="field" lang="it" placeholder={t('term')} aria-label={t('term')} value={term} onChange={(e) => setTerm(e.target.value)} />
              <input className="field" lang="it" placeholder={t('spokenAs')} aria-label={t('spokenAs')} value={spoken} onChange={(e) => setSpoken(e.target.value)} />
              <button className="btn btn-small" type="submit" disabled={!term.trim() || !spoken.trim()}>
                {t('add')}
              </button>
            </form>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t('storage')}</h2>
          <div className="list">
            <div className="list-row">
              <span className="grow">{t('voiceFiles')}</span>
              <span className="caption" dir="ltr">{storage ? `${MB(storage.voiceBytes)} MB` : '…'}</span>
              {installed ? (
                <button className="btn btn-small" onClick={() => void remove()}>
                  {t('remove')}
                </button>
              ) : null}
            </div>
            <div className="list-row">
              <span className="grow">{t('madeChapters')}</span>
              <span className="caption" dir="ltr">{storage ? `${storage.renders} · ${MB(storage.renderBytes)} MB` : '…'}</span>
              {storage?.renders ? (
                <button className="btn btn-small" onClick={() => void deleteChapters()}>
                  {t('remove')}
                </button>
              ) : null}
            </div>
          </div>
          <p className="caption" style={{ margin: '8px 4px 0' }}>{t('privacy')}</p>
        </section>
      </main>
    </>
  );
}
