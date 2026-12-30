import { useState } from 'react';
import { haptic, Tip } from './core';
import { LANG_ART, THEME_ART } from './switchArt';
import { ThemePref, useThemeStore } from './theme';
import { useLangStore, useT } from '../i18n';

const NEXT_THEME: Record<ThemePref, ThemePref> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

function Art({ art, className }: { art: string; className: string }) {
  return (
    <svg
      viewBox="0 0 44 44"
      className={className}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: art }}
    />
  );
}

/** One round button: each press moves to the next choice, whose picture rises over the last. */
function PictureButton({
  art,
  label,
  onClick,
}: {
  art: string;
  label: string;
  onClick: () => void;
}) {
  const [under, setUnder] = useState(art);
  return (
    <Tip label={label} side="left">
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          setUnder(art);
          haptic();
          onClick();
        }}
        className="relative h-11 w-11 overflow-hidden rounded-full transition-transform duration-200 ease-spring hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-95"
      >
        <Art art={under} className="absolute inset-0 h-full w-full" />
        <Art
          key={art}
          art={art}
          className={`absolute inset-0 h-full w-full ${art === under ? '' : 'animate-rise'}`}
        />
      </button>
    </Tip>
  );
}

/** Same as the device, light, dark. Saved, and applied before paint by index.html. */
export function ThemeSwitch() {
  const tr = useT();
  const { pref, setPref } = useThemeStore();
  return (
    <PictureButton
      art={THEME_ART[pref]}
      label={tr.theme[pref]}
      onClick={() => setPref(NEXT_THEME[pref])}
    />
  );
}

export function LangSwitch() {
  const tr = useT();
  const { lang, setLang } = useLangStore();
  return (
    <PictureButton
      art={LANG_ART[lang]}
      label={tr.lang}
      onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
    />
  );
}
