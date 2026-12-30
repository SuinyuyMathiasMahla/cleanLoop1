// The named areas a place can be set by (config/areas.json, positions from OpenStreetMap).

export interface Area {
  name: string;
  latitude: number;
  longitude: number;
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** The areas whose name has every word typed, those that start with it first. */
export function findAreas(areas: Area[], typed: string): Area[] {
  const wanted = plain(typed);
  const words = wanted.split(/\s+/);
  const starts = (area: Area) => (plain(area.name).startsWith(wanted) ? 0 : 1);
  return areas
    .filter((area) => words.every((word) => plain(area.name).includes(word)))
    .sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name));
}

/** Close enough at this distance to treat the ground as flat. */
function kmBetween(a: { latitude: number; longitude: number }, b: Area): number {
  const kmPerDegree = 111.2;
  const north = a.latitude - b.latitude;
  const east = (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east) * kmPerDegree;
}

/** The nearest area to a spot, or undefined when none is within `maxKm`. */
export function areaAt(
  areas: Area[],
  spot: { latitude: number; longitude: number },
  maxKm: number,
): Area | undefined {
  return areas
    .map((area) => ({ area, km: kmBetween(spot, area) }))
    .filter(({ km }) => km <= maxKm)
    .sort((a, b) => a.km - b.km)[0]?.area;
}
