import React from 'react';
import { IconButton } from './Button';
import { Row } from './blocks';
import { Menu, MenuOption } from './Menu';
import type { IconName } from './core';
import { ThemePref, useThemeStore } from '@/theme/theme';
import { Lang, LANGS, useLangStore, useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { profileApi } from '@/services/api';

const THEME_ICON: Record<ThemePref, IconName> = { system: 'device', light: 'sun', dark: 'moon' };

function useThemeMenu() {
  const tr = useT();
  const value = useThemeStore((s) => s.pref);
  const onChange = useThemeStore((s) => s.setPref);
  const options: MenuOption<ThemePref>[] = [
    { key: 'light', label: tr.theme.lightShort, icon: THEME_ICON.light },
    { key: 'dark', label: tr.theme.darkShort, icon: THEME_ICON.dark },
    { key: 'system', label: tr.theme.systemShort, icon: THEME_ICON.system },
  ];
  return { label: tr.profile.theme, value, onChange, options };
}

function useLangMenu() {
  const tr = useT();
  const value = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const onChange = (lang: Lang) => {
    setLang(lang);
    // Best effort: the screen changes at once; the saved choice only steers push messages
    if (useAuthStore.getState().user) profileApi.update({ language: lang }).catch(() => {});
  };
  return { label: tr.profile.language, value, onChange, options: LANGS };
}

const nameOf = <K extends string>(m: { value: K; options: MenuOption<K>[] }) =>
  m.options.find((o) => o.key === m.value)?.label;

/** Header icons for the language and the theme; each opens a small menu. */
export function LangButton({ variant }: { variant?: 'glass' }) {
  const menu = useLangMenu();
  return (
    <Menu {...menu}>
      {(open) => (
        <IconButton
          variant={variant}
          icon="language"
          label={`${menu.label}, ${nameOf(menu)}`}
          onPress={open}
        />
      )}
    </Menu>
  );
}

export function ThemeButton({ variant }: { variant?: 'glass' }) {
  const menu = useThemeMenu();
  return (
    <Menu {...menu}>
      {(open) => (
        <IconButton
          variant={variant}
          icon={THEME_ICON[menu.value]}
          label={`${menu.label}, ${nameOf(menu)}`}
          onPress={open}
        />
      )}
    </Menu>
  );
}

/** The same two menus as settings rows. */
export function LangRow() {
  const menu = useLangMenu();
  return (
    <Menu {...menu}>
      {(open) => <Row icon="language" label={menu.label} value={nameOf(menu)} onPress={open} />}
    </Menu>
  );
}

export function ThemeRow() {
  const menu = useThemeMenu();
  return (
    <Menu {...menu}>
      {(open) => (
        <Row icon={THEME_ICON[menu.value]} label={menu.label} value={nameOf(menu)} onPress={open} />
      )}
    </Menu>
  );
}
