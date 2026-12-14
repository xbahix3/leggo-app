import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/literata';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/figtree';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/noto-naskh-arabic';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import { App } from './app/App';
import { loadDictionaryPack } from './core/lang/pack';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// The Wiktionary pack is large, so it loads after the first screen is up.
setTimeout(() => void loadDictionaryPack(), 800);
