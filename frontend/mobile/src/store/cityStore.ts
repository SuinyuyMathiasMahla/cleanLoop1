import { create } from 'zustand';
import { citiesApi } from '@/services/api';
import { useLangStore } from '@/i18n';
import {
  readDocument,
  readSetting,
  readSettingSync,
  writeDocument,
  writeSetting,
} from '@/utils/storage';
import type { City } from '@/utils/areas';
import bundled from '@/config/cities.json';

// The city the person chose on the first launch, and the cities to choose from. The list
// comes from the server, so a new city needs no new version of the app; the last list
// received, or the one the app ships with, stands in without a connection.
const KEY = 'cl-city';
const LIST_KEY = 'cl-cities';

interface CityState {
  cities: City[];
  cityId: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  refresh: () => Promise<void>;
  setCity: (id: string) => void;
  clear: () => void;
}

const usable = (list: unknown): list is City[] =>
  Array.isArray(list) && list.length > 0 && list.every((c) => c?.id && c.name && c.areas);

export const useCityStore = create<CityState>((set, get) => ({
  cities: bundled.cities,
  cityId: readSettingSync(KEY) || null,
  loaded: false,

  load: async () => {
    const [cityId, list] = await Promise.all([readSetting(KEY), readDocument(LIST_KEY)]);
    set({ cityId: cityId || null, loaded: true, ...(usable(list) ? { cities: list } : {}) });
    get().refresh();
  },

  refresh: async () => {
    try {
      const { cities } = (await citiesApi.list()).data;
      if (!usable(cities)) return;
      set({ cities });
      writeDocument(LIST_KEY, cities);
      // A city that is no longer served has to be chosen again
      const { cityId, clear } = get();
      if (cityId && !cities.some((c) => c.id === cityId)) clear();
    } catch {
      // The list already here will do
    }
  },

  setCity: (id) => {
    set({ cityId: id });
    writeSetting(KEY, id);
  },

  clear: () => {
    set({ cityId: null });
    writeSetting(KEY, '');
  },
}));

/** The chosen city, with its texts in the chosen language. */
export function useCity() {
  const lang = useLangStore((s) => s.lang);
  const cities = useCityStore((s) => s.cities);
  const cityId = useCityStore((s) => s.cityId);
  const city = cities.find((c) => c.id === cityId) ?? cities[0];
  return {
    ...city,
    organisation: city.organisation[lang],
    contact: city.contact[lang],
    pictureLabel: city.pictureLabel?.[lang],
  };
}
