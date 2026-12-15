import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { phrasesYouMet, savePhrase, savedPhraseKeys } from '../../core/lang/frasario';
import { playSentence } from '../../core/audio/sentenceAudio';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toastStore';
import { fill, useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import './learn.css';

/** Frasario (F-DF-04): the set phrases you have met, each with the sentence you met it in. */
export function FrasarioPage() {
  const t = useT();
  const navigate = useNavigate();
  const lang = useSettings((s) => s.uiLang);
  const toast = useToast((s) => s.show);
  const found = useLiveQuery(() => phrasesYouMet(), []);
  const saved = useLiveQuery(() => savedPhraseKeys(), []);
  if (!found) return null;

  return (
    <>
      <TopBar fallback="/words" title={t('frasario')} />
      <main className="page">
        <p className="caption">{t('frasarioIntro')}</p>
        {found.length === 0 ? (
          <div className="empty">
            <Icon name="words" size={36} />
            <p>{t('frasarioEmpty')}</p>
            <button className="btn" onClick={() => void navigate('/library')}>{t('library')}</button>
          </div>
        ) : (
          <div className="list phrase-list" style={{ marginTop: 12 }}>
            {found.map(({ phrase, count, example, bookTitle }) => {
              const isSaved = saved?.has(phrase.key) ?? false;
              return (
                <article key={phrase.key} className="card phrase-card" aria-label={phrase.key}>
                  <div className="phrase-head">
                    <h2 lang="it">{phrase.key}</h2>
                    <span className="caption">{fill(t('timesInBooks'), { n: count })}</span>
                  </div>
                  <p lang={lang}>{phrase[lang]}</p>
                  <p className="caption" lang={lang === 'ar' ? 'en' : 'ar'}>{phrase[lang === 'ar' ? 'en' : 'ar']}</p>
                  <blockquote lang="it" dir="ltr">{example.text}</blockquote>
                  <p className="caption">{t('inBook')} <span lang="it">{bookTitle}</span></p>
                  <div className="lk-actions">
                    <button className="btn btn-small" onClick={() => void playSentence(example).catch(() => toast(t('noVoice')))}>
                      <Icon name="play" size={16} filled /> {t('playSentence')}
                    </button>
                    <button
                      className={isSaved ? 'btn btn-small' : 'btn btn-small btn-primary'}
                      disabled={isSaved}
                      onClick={() => void savePhrase(phrase.key, example.id).then(() => toast(`${phrase.key}: ${t('saved')}`))}
                    >
                      <Icon name={isSaved ? 'check' : 'plus'} size={16} /> {isSaved ? t('saved') : t('save')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
