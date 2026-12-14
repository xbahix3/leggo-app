import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from './Icon';
import { useT } from '../app/i18n';

/** Sticky top bar with a back button. Falls back to a given path when there is no history. */
export function TopBar({ title, fallback = '/', right }: { title?: ReactNode; fallback?: string; right?: ReactNode }) {
  const navigate = useNavigate();
  const t = useT();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(fallback, { replace: true });
  };
  return (
    <header className={`topbar${scrolled ? ' scrolled' : ''}`}>
      <button className="icon-btn flip-rtl" onClick={back} aria-label={t('back')}>
        <Icon name="back" />
      </button>
      <div className="topbar-title">{title}</div>
      <div style={{ display: 'flex', minWidth: 44, justifyContent: 'flex-end' }}>{right}</div>
    </header>
  );
}
