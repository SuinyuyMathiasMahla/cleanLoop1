// The cities the app serves and the named areas a place in one can be set by. They come from
// the server, or config/cities.json without a connection; positions are from OpenStreetMap.

export interface Area {
  name: string;
  latitude: number;
  longitude: number;
}

type Words = { en: string; fr: string };
type Spot = { latitude: number; longitude: number };

export interface City extends Area {
  id: string;
  /** How far from the middle the city is served. */
  radiusKm: number;
  /** Who answers the reports here: a council or any other organisation. */
  organisation: Words;
  /** How to reach them. */
  contact: Words;
  phoneExample: string;
  /** A web address, or the name of a picture that ships with the app. */
  picture?: string;
  pictureLabel?: Words;
  areas: Area[];
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** The areas whose name has every word typed, those that start with it first. */
export function findAreas<A extends Area>(areas: A[], typed: string): A[] {
  const wanted = plain(typed);
  const words = wanted.split(/\s+/);
  const starts = (area: Area) => (plain(area.name).startsWith(wanted) ? 0 : 1);
  return areas
    .filter((area) => words.every((word) => plain(area.name).includes(word)))
    .sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name));
}

/** Close enough at this distance to treat the ground as flat. */
function kmBetween(a: Spot, b: Spot): number {
  const kmPerDegree = 111.2;
  const north = a.latitude - b.latitude;
  const east = (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east) * kmPerDegree;
}

/** Every area with its distance from the spot, the closest first. */
export function byDistance<A extends Area>(areas: A[], spot: Spot): { area: A; km: number }[] {
  return areas.map((area) => ({ area, km: kmBetween(spot, area) })).sort((a, b) => a.km - b.km);
}

/** The nearest area to a spot, or undefined when none is within `maxKm`. */
export function areaAt(areas: Area[], spot: Spot, maxKm: number): Area | undefined {
  return byDistance(areas, spot).find(({ km }) => km <= maxKm)?.area;
}

/**
 * The city a spot is in: the nearest one that reaches it, if any does. The backend sorts the
 * public feed by the same rule (backend/lambda/reports/cities.ts).
 */
export function cityAt<C extends Area & { radiusKm: number }>(
  cities: C[],
  spot: Spot,
): C | undefined {
  return byDistance(cities, spot).find(({ area, km }) => km <= area.radiusKm)?.area;
}
