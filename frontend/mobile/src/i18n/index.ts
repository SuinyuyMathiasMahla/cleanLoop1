import { create } from 'zustand';
import { en, Dict } from './en';
import { fr } from './fr';
import { readSetting, readSettingSync, writeSetting } from '@/utils/storage';

export type Lang = 'en' | 'fr';

/** Each language under its own name, as people look for it. */
export const LANGS: { key: Lang; label: string }[] = [
  { key: 'en', label: 'English' },
  { key: 'fr', label: 'Français' },
];
const KEY = 'cl-lang';
const DICTS: Record<Lang, Dict> = { en, fr };

const asLang = (v: string | null): Lang => (v === 'fr' ? 'fr' : 'en');

interface LangState {
  lang: Lang;
  load: () => Promise<void>;
  setLang: (lang: Lang) => void;
}

export const useLangStore = create<LangState>((set) => ({
  lang: asLang(readSettingSync(KEY)),
  load: async () => set({ lang: asLang(await readSetting(KEY)) }),
  setLang: (lang) => {
    set({ lang });
    writeSetting(KEY, lang);
  },
}));

/** The strings for the chosen language. */
export function useT(): Dict {
  return DICTS[useLangStore((s) => s.lang)];
}

/** For code outside React (stores, alerts). */
export function t(): Dict {
  return DICTS[useLangStore.getState().lang];
}

export function timeAgo(d: Dict, iso?: string | null): string {
  if (!iso) return '';
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return d.common.justNow;
  if (mins < 60) return d.common.minAgo(mins);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return d.common.hAgo(hours);
  const days = Math.floor(hours / 24);
  if (days < 7) return d.common.dAgo(days);
  return formatDate(d, iso);
}

export function formatDate(d: Dict, iso: string, opts?: Intl.DateTimeFormatOptions): string {
  return new Date(iso).toLocaleDateString(d.locale, opts ?? { day: 'numeric', month: 'short' });
}

export function formatTime(d: Dict, iso: string): string {
  return new Date(iso).toLocaleTimeString(d.locale, { hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(fromIso: string, toIso: string): string {
  const mins = Math.max(
    1,
    Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000),
  );
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h} h ${mins % 60} min`;
  return `${Math.round(h / 24)} d`;
}

export function dayLabel(d: Dict, iso: string): string {
  const day = new Date(iso).toDateString();
  if (day === new Date().toDateString()) return d.common.today;
  if (day === new Date(Date.now() - 86400000).toDateString()) return d.common.yesterday;
  return formatDate(d, iso, { day: 'numeric', month: 'long' });
}

export function typeLabel(d: Dict, type?: string): string {
  if (!type) return d.types.fallback;
  if (type.includes('overflow') || type.includes('bin')) return d.types.overflow;
  if (type.includes('dump')) return d.types.dumping;
  return d.types.fallback;
}
