import { useEffect, useState } from 'react';
import { useSettings } from './settings';

/** Applies the theme, text direction and reader text settings to <html>. */
export function useApplyTheme(): void {
  const { theme, autoDark, uiLang, readerSize, readerLeading } = useSettings();
  const [dark, setDark] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => setDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const effective = autoDark && dark && theme !== 'notturno' ? (theme === 'carta' ? 'carta-sera' : 'notturno') : theme;
    root.dataset.theme = effective;
    root.lang = uiLang === 'ar' ? 'ar' : 'en';
    root.dir = uiLang === 'ar' ? 'rtl' : 'ltr';
    root.style.setProperty('--read-size', `${readerSize}px`);
    root.style.setProperty('--read-leading', String(readerLeading));
    const surface = getComputedStyle(root).getPropertyValue('--surface').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface || '#F7F3EA');
  }, [theme, autoDark, dark, uiLang, readerSize, readerLeading]);
}
