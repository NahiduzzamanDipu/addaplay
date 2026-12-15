import { create } from 'zustand';
import type { Language, ThemeMode } from '../types';
import { soundEngine } from '../lib/sound';
import { translate } from '../i18n/translations';

interface PrefsState {
  theme: ThemeMode;
  language: Language;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
}

const PREFS_KEY = 'addaplay_prefs_v2';

function loadInitial(): Pick<PrefsState, 'theme' | 'language' | 'soundEnabled' | 'hapticsEnabled'> {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        language: parsed.language === 'en' ? 'en' : 'bn',
        soundEnabled: parsed.soundEnabled !== false,
        hapticsEnabled: parsed.hapticsEnabled !== false,
      };
    }
  } catch {
    // Default
  }
  return { theme: 'dark', language: 'bn', soundEnabled: true, hapticsEnabled: true };
}

function applyThemeDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#102326' : '#F4F7F2');
  }
}

function applyLangDom(language: Language): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
}

const initial = loadInitial();
applyThemeDom(initial.theme);
applyLangDom(initial.language);
soundEngine.enabled = initial.soundEnabled;
soundEngine.hapticsEnabled = initial.hapticsEnabled;

function persist(state: Pick<PrefsState, 'theme' | 'language' | 'soundEnabled' | 'hapticsEnabled'>): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export const usePrefsStore = create<PrefsState>((set, get) => ({
  ...initial,
  setTheme: (theme) => {
    applyThemeDom(theme);
    set({ theme });
    persist({ ...get(), theme });
  },
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },
  setLanguage: (language) => {
    applyLangDom(language);
    set({ language });
    persist({ ...get(), language });
  },
  toggleLanguage: () => {
    const next = get().language === 'en' ? 'bn' : 'en';
    get().setLanguage(next);
  },
  setSoundEnabled: (soundEnabled) => {
    soundEngine.enabled = soundEnabled;
    set({ soundEnabled });
    persist({ ...get(), soundEnabled });
  },
  setHapticsEnabled: (hapticsEnabled) => {
    soundEngine.hapticsEnabled = hapticsEnabled;
    set({ hapticsEnabled });
    persist({ ...get(), hapticsEnabled });
  },
}));

export function useT() {
  const language = usePrefsStore((s) => s.language);
  return {
    lang: language,
    t: (key: string, vars?: Record<string, string | number>) => translate(language, key, vars),
    pick: <T,>(en: T, bn: T): T => (language === 'bn' ? bn : en),
  };
}
