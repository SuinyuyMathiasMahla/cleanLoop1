import { useWindowDimensions } from 'react-native';
import { space } from '@/theme/tokens';

/** From this width up there is room for things side by side. */
export const ROOMY = 520;
/** The widest the content of a full-width page gets. */
const WIDEST = 1680;

/** The margin every edge on a page lines up with. */
export function gutterFor(width: number) {
  if (width < ROOMY) return space.xl;
  return width < 1000 ? 40 : Math.min(88, Math.round(width * 0.045));
}

/** The columns a full-width page lines up on: margin, room between them, and how many fit. */
export function useGrid() {
  const { width: screen } = useWindowDimensions();
  const gutter = gutterFor(screen);
  const width = Math.min(screen, WIDEST) - gutter * 2;
  const columns = width < 480 ? 1 : width < 900 ? 2 : width < 1240 ? 3 : 4;
  const gap = columns === 1 ? space.md : space.lg;
  return {
    gutter,
    gap,
    columns,
    /** The room between the margins, and that of one column. */
    width,
    column: Math.floor((width - gap * (columns - 1)) / columns),
    /** Words and a picture fit next to each other. */
    beside: width >= 640,
    /** Two parts of a page fit next to each other. */
    wide: width >= 900,
    /** How many cards made of a small picture and words fit in a row. */
    rows: width >= 1240 ? 3 : width >= 640 ? 2 : 1,
  };
}
