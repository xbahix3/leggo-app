import type { LensId } from '../core/grammar/patterns';
import { create } from 'zustand';
import { db } from '../core/store/db';

export type ThemeName = 'carta' | 'piazza' | 'notturno';
export type UiLang = 'en' | 'ar';

export interface Settings {
  uiLang: UiLang;
  theme: ThemeName;
  autoDark: boolean;
  readerSize: number;
  readerLeading: number;
  readerMode: 'scroll' | 'paged';
  speed: number;
  nextAction: 'next' | 'mark';
  onboarded: boolean;
  level: 'A1' | 'A2' | 'B1' | 'B2';
  showTranslationsByDefault: boolean;
  /** Which voice reads books without prepared narration, when Paola is on the phone. */
  ownVoice: 'device' | 'system';
  /** Where the app opens: Today, the last book you read, or what you last listened to. */
  openTo: 'today' | 'book' | 'listen';
  /** Nebbia: during read-along, blur every word you already know. */
  nebbia: boolean;
  /** Ponte layer: underline words from Arabic, false friends and look-alikes in the reader. */
  ponteLayer: boolean;
  /** Grammar lens: tint the words of one kind of grammar in the reader. */
  grammarLens: LensId | 'none';
}

export const DEFAULT_SETTINGS: Settings = {
  uiLang: 'en',
  theme: 'carta',
  autoDark: true,
  readerSize: 19,
  readerLeading: 1.6,
  readerMode: 'scroll',
  speed: 1,
  nextAction: 'next',
  onboarded: false,
  level: 'A2',
  showTranslationsByDefault: false,
  ownVoice: 'device',
  openTo: 'today',
  nebbia: false,
  ponteLayer: false,
  grammarLens: 'none'
};

interface SettingsState extends Settings {
  loaded: boolean;
  load: () => Promise<void>;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
}

export const useSettings = create<SettingsState>((setState) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    const rows = await db.settings.toArray();
    const values: Partial<Settings> = {};
    for (const r of rows) (values as Record<string, unknown>)[r.key] = r.value;
    setState({ ...DEFAULT_SETTINGS, ...values, loaded: true });
  },
  set: (key, value) => {
    setState({ [key]: value } as Partial<SettingsState>);
    void db.settings.put({ key, value });
  }
}));
