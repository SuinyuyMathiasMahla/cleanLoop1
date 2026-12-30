import { create } from 'zustand';
import { en, Dict } from './en';
import { fr } from './fr';

export type Lang = 'en' | 'fr';

/** Each language under its own name, as people look for it. */
export const LANGS: { key: Lang; label: string }[] = [
  { key: 'en', label: 'English' },
  { key: 'fr', label: 'Français' },
];
const KEY = 'cl-lang';
const read = (): Lang => {
  try {
    return localStorage.getItem(KEY) === 'fr' ? 'fr' : 'en';
  } catch {
    return 'en';
  }
};

interface LangState {
  lang: Lang;
  setLang: (lang: Lang) => void;
}

export const useLangStore = create<LangState>((set) => ({
  lang: read(),
  setLang: (lang) => {
    set({ lang });
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // The choice lasts for this visit only.
    }
  },
}));

const DICTS: Record<Lang, Dict> = { en, fr };

/** The strings for the chosen language. */
export function useT(): Dict {
  return DICTS[useLangStore((s) => s.lang)];
}

export function t(): Dict {
  return DICTS[useLangStore.getState().lang];
}

const valid = (v?: string | number | Date | null) => {
  if (v === undefined || v === null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function ago(d: Dict, v?: string | number | Date | null): string {
  const date = valid(v);
  if (!date) return d.common.unknownDate;
  const mins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return d.common.justNow;
  if (mins < 60) return d.common.minAgo(mins);
  const h = Math.floor(mins / 60);
  if (h < 24) return d.common.hAgo(h);
  const days = Math.floor(h / 24);
  if (days < 30) return d.common.dAgo(days);
  return fmtDate(d, date);
}

export function fmtDate(
  d: Dict,
  v?: string | number | Date | null,
  opts?: Intl.DateTimeFormatOptions,
): string {
  const date = valid(v);
  return date
    ? date.toLocaleDateString(d.locale, opts ?? { day: 'numeric', month: 'short', year: 'numeric' })
    : d.common.unknownDate;
}

export function fmtDateTime(d: Dict, v?: string | number | Date | null): string {
  const date = valid(v);
  return date
    ? date.toLocaleString(d.locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : d.common.unknownDate;
}

export function typeLabel(d: Dict, type?: string): string {
  if (!type) return d.types.other;
  return (d.types as Record<string, string>)[type] ?? type.replace(/_/g, ' ');
}

export { valid as validDate };
export type { Dict };
