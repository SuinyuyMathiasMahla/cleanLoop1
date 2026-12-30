import type { IconName } from './core';
import { IconMenu } from './Menu';
import { ThemePref, useThemeStore } from './theme';
import { LANGS, useLangStore, useT } from '../i18n';

const THEME_ICON: Record<ThemePref, IconName> = { system: 'system', light: 'sun', dark: 'moon' };

/** Light, dark or same as the device. Saved, and applied before paint by index.html. */
export function ThemeSwitch() {
  const tr = useT();
  const { pref, setPref } = useThemeStore();
  return (
    <IconMenu
      icon={THEME_ICON[pref]}
      label={tr.theme.label}
      value={pref}
      onChange={setPref}
      options={(['light', 'dark', 'system'] as const).map((key) => ({
        key,
        label: tr.theme[key],
        icon: THEME_ICON[key],
      }))}
    />
  );
}

export function LangSwitch() {
  const tr = useT();
  const { lang, setLang } = useLangStore();
  return (
    <IconMenu
      icon="language"
      label={tr.langLabel}
      value={lang}
      onChange={setLang}
      options={LANGS}
    />
  );
}
