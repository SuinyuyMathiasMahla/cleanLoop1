import { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { dark, light, Palette } from './tokens';
import { readSetting, readSettingSync, writeSetting } from '@/utils/storage';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'cl-theme';

const asPref = (v: string | null): ThemePref =>
  v === 'light' || v === 'dark' || v === 'system' ? v : 'system';

interface ThemeState {
  pref: ThemePref;
  loaded: boolean;
  load: () => Promise<void>;
  setPref: (pref: ThemePref) => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  // On the web the saved choice is read before the first frame, so it never flashes.
  pref: asPref(readSettingSync(KEY)),
  loaded: readSettingSync(KEY) !== null,
  load: async () => {
    if (get().loaded) return;
    set({ pref: asPref(await readSetting(KEY)), loaded: true });
  },
  setPref: (pref) => {
    set({ pref });
    writeSetting(KEY, pref);
  },
}));

const PaletteContext = createContext<Palette | null>(null);

/** Gives a part of the page its own palette, whatever the theme. */
export const PaletteProvider = PaletteContext.Provider;

/** The palette where this is drawn: that of the part of the page it is in, else the theme's. */
export function useTheme(): Palette {
  const page = usePageTheme();
  return useContext(PaletteContext) ?? page;
}

/** The palette for the current choice, following the phone when set to system. */
export function usePageTheme(): Palette {
  const pref = useThemeStore((s) => s.pref);
  const system = useColorScheme();
  const scheme = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  return scheme === 'dark' ? dark : light;
}
