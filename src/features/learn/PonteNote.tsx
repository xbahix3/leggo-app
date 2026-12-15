import type { PonteKind, PonteNote as Note } from '../../core/lang/ponte';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';

export function PonteBadge({ kind }: { kind: PonteKind }) {
  const t = useT();
  return <span className={`ponte-badge ponte-${kind}`}>{t(`ponte_${kind}`)}</span>;
}

/** One Ponte note in the lookup sheet: its kind, the note, and where it comes from. */
export function PonteNoteView({ note }: { note: Note }) {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const text = note.kind === 'cognate' ? null : lang === 'ar' && note.ar ? note.ar : note.en;
  return (
    <div className="lk-ponte">
      <PonteBadge kind={note.kind} />
      {!note.sure ? <span className="caption"> {t('possibly')}</span> : null}
      {text ? <p lang={lang === 'ar' && note.ar ? 'ar' : 'en'}>{text}</p> : null}
      <p className="caption">{note.source === 'list' ? t('ponteSourceList') : t('ponteSourceSpelling')}</p>
    </div>
  );
}
