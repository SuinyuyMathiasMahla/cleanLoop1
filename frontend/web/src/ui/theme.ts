import { create } from 'zustand';

export type ThemePref = 'system' | 'light' | 'dark';

// index.html applies the same key before the first paint, so the page never flashes.
const KEY = 'cl-theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
}

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

interface ThemeState {
  pref: ThemePref;
  setPref: (pref: ThemePref) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  pref: read(),
  setPref: (pref) => {
    set({ pref });
    apply(pref);
    try {
      localStorage.setItem(KEY, pref);
    } catch {
      // The choice lasts for this visit only.
    }
  },
}));

// Follow the device while the choice is "system".
media().addEventListener('change', () => {
  if (useThemeStore.getState().pref === 'system') apply('system');
});
