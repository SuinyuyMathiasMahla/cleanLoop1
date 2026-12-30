// Positions on a map made of 256-point square pictures (Web Mercator, as OpenStreetMap
// serves them). At zoom z the world is 256 * 2^z points wide.

export interface Point {
  latitude: number;
  longitude: number;
}

export const TILE = 256;

/** Where a place is on the whole map at a zoom, in points from its top left corner. */
export function toWorld({ latitude, longitude }: Point, zoom: number): { x: number; y: number } {
  const size = TILE * 2 ** zoom;
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** The place at a point of the whole map; the opposite of toWorld. */
export function toPlace({ x, y }: { x: number; y: number }, zoom: number): Point {
  const size = TILE * 2 ** zoom;
  const n = Math.PI - (2 * Math.PI * y) / size;
  return {
    latitude: (180 / Math.PI) * Math.atan(Math.sinh(n)),
    longitude: (x / size) * 360 - 180,
  };
}

/** The map pictures that cover a view centred on a point, with `spare` more on each side. */
export function tilesFor(
  center: { x: number; y: number },
  view: { width: number; height: number },
  zoom: number,
  spare = 1,
): { x: number; y: number }[] {
  const last = 2 ** zoom - 1;
  const range = (middle: number, length: number) => {
    const from = Math.max(0, Math.floor((middle - length / 2) / TILE) - spare);
    const to = Math.min(last, Math.floor((middle + length / 2) / TILE) + spare);
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  };
  const columns = range(center.x, view.width);
  return range(center.y, view.height).flatMap((y) => columns.map((x) => ({ x, y })));
}
