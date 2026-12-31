/**
 * What to resize a photo to so neither side is longer than `longSide`: the longer side
 * only, since the other follows. Null when the photo already fits; it is never enlarged.
 */
export function resizeFor(
  { width, height }: { width: number; height: number },
  longSide: number,
): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= longSide) return null;
  return width >= height ? { width: longSide } : { height: longSide };
}
