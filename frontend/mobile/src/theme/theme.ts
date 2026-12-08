import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { dark, light, Palette } from './tokens';
import { readSetting, readSettingSync, writeSetting } from '@/utils/storage';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'cl-theme';
const ORDER: ThemePref[] = ['system', 'light', 'dark'];

const asPref = (v: string | null): ThemePref =>
  v === 'light' || v === 'dark' || v === 'system' ? v : 'system';

interface ThemeState {
  pref: ThemePref;
  loaded: boolean;
  load: () => Promise<void>;
  setPref: (pref: ThemePref) => void;
  cycle: () => void;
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
  cycle: () => get().setPref(ORDER[(ORDER.indexOf(get().pref) + 1) % ORDER.length]),
}));

/** The palette for the current choice, following the phone when set to system. */
export function useTheme(): Palette {
  const pref = useThemeStore((s) => s.pref);
  const system = useColorScheme();
  const scheme = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  return scheme === 'dark' ? dark : light;
}
