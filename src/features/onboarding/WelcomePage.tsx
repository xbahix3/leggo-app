import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useT } from '../../app/i18n';
import { useSettings, type Settings, type ThemeName, type UiLang } from '../../app/settings';

const START_BOOK: Record<Settings['level'], string> = {
  A1: 'starter-caffe-di-marco',
  A2: 'starter-caffe-di-marco',
  B1: 'starter-il-treno-per-napoli',
  B2: 'starter-la-lettera-nel-cassetto'
};

/** First use (J1): three quick choices, then straight into a story with a tappable word. */
export function WelcomePage() {
  const t = useT();
  const navigate = useNavigate();
  const s = useSettings();
  const [step, setStep] = useState(0);

  const finish = () => {
    s.set('onboarded', true);
    void navigate(`/read/${START_BOOK[s.level]}`, { replace: true });
  };

  return (
    <main className="welcome">
      <p className="mark" lang="it" aria-hidden="true">Leggo</p>
      {step === 0 ? (
        <>
          <h1>{t('welcomeTitle')}</h1>
          <p className="muted">{t('welcomeBody')}</p>
          <div className="grow" />
          <h2 style={{ fontSize: 16 }}>{t('chooseLanguage')}</h2>
          <div className="choices" role="radiogroup" aria-label={t('chooseLanguage')}>
            {(['en', 'ar'] as UiLang[]).map((l) => (
              <button key={l} className="choice" role="radio" aria-checked={s.uiLang === l} onClick={() => s.set('uiLang', l)} lang={l}>
                <span className="dot" />
                {l === 'en' ? 'English' : 'العربيّة الفصحى'}
              </button>
            ))}
          </div>
        </>
      ) : step === 1 ? (
        <>
          <h1>{t('chooseLevel')}</h1>
          <div className="choices" role="radiogroup" aria-label={t('chooseLevel')}>
            {(['A1', 'A2', 'B1', 'B2'] as Settings['level'][]).map((l) => (
              <button key={l} className="choice" role="radio" aria-checked={s.level === l} onClick={() => s.set('level', l)}>
                <span className="dot" />
                <span className="grow">{t(`level_${l}`)}</span>
                <span className="caption">{l}</span>
              </button>
            ))}
          </div>
          <div className="grow" />
        </>
      ) : (
        <>
          <h1>{t('chooseLook')}</h1>
          <div className="theme-tiles" role="radiogroup" aria-label={t('chooseLook')}>
            {(['carta', 'piazza', 'notturno'] as ThemeName[]).map((th) => (
              <button key={th} className="theme-tile" role="radio" aria-checked={s.theme === th} onClick={() => s.set('theme', th)}>
                <span className={`swatch swatch-${th}`} aria-hidden="true">Aa</span>
                {th[0]!.toUpperCase() + th.slice(1)}
              </button>
            ))}
          </div>
          <div className="grow" />
        </>
      )}
      <div className="steps-dots" aria-hidden="true">
        {[0, 1, 2].map((i) => <span key={i} data-on={i === step} />)}
      </div>
      <button className="btn btn-primary btn-block" onClick={() => (step < 2 ? setStep(step + 1) : finish())}>
        {step < 2 ? t('next') : t('begin')}
      </button>
    </main>
  );
}
