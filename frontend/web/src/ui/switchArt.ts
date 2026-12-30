// The pictures on the theme and language buttons, 44 by 44, as SVG inner markup. Both apps
// keep the same copy, as they do with icons.ts.

const FOREST = '#1E3527';
const SAGE = '#A7B9A0';
const DAY = '#DCE4D8';
const WHITE = '#FFFFFF';
const NIGHT = '#0C1810';

const sky = (fill: string, x = 0) => `<rect x="${x}" width="44" height="44" fill="${fill}"/>`;
const hill = (fill: string) =>
  `<path d="M0 44V34L15 24c2-1.3 4-1.3 6 0L44 37V44Z" fill="${fill}"/>`;
const rays =
  '<path d="M22 4.5v2.5M31.5 8.5l-1.7 1.7M12.5 8.5l1.7 1.7M35.5 16h-2.5M8.5 16h2.5" stroke="#1E3527" stroke-width="2" stroke-linecap="round" fill="none"/>';

/** Mount Cameroon by day, by night, or half and half when the device decides. */
export const THEME_ART = {
  light: `${sky(DAY)}<circle cx="22" cy="16" r="6.5" fill="${FOREST}"/>${rays}${hill(SAGE)}`,
  dark:
    sky(FOREST) +
    `<path d="M25.5 6.5a8.5 8.5 0 1 0 6.5 12.5a7.5 7.5 0 0 1-6.5-12.5Z" fill="${WHITE}"/>` +
    `<circle cx="11" cy="9" r="1.3" fill="${SAGE}"/><circle cx="35" cy="9" r="1.5" fill="${SAGE}"/><circle cx="8" cy="19" r="1" fill="${SAGE}"/>` +
    hill(NIGHT),
  system:
    sky(DAY) +
    sky(FOREST, 22) +
    `<path d="M22 8.5a7.5 7.5 0 0 0 0 15Z" fill="${FOREST}"/><path d="M22 8.5a7.5 7.5 0 0 1 0 15Z" fill="${WHITE}"/>` +
    `<circle cx="36" cy="11" r="1.4" fill="${SAGE}"/>` +
    `<path d="M0 44V34L15 24c2-1.3 4-1.3 6 0l1 .6V44Z" fill="${SAGE}"/><path d="M22 24.6L44 37V44H22Z" fill="${NIGHT}"/>`,
} as const;

const EN = 'M15.5 22h-4v8.5h4M11.5 26.2h3.5M19 30.5V22l5 8.5V22';
const FR = 'M15.5 22h-4v8.5M11.5 26.2h3.5M19 30.5V22h2.6a2.5 2.5 0 0 1 0 5H19M21.8 27l2.4 3.5';

/** Two speech bubbles: the language in use speaks in front, the other waits behind. */
const speak = (letters: string) =>
  sky(DAY) +
  `<path d="M22 7h11a5 5 0 0 1 5 5v7a5 5 0 0 1-3 4.6V28l-5-4H22a5 5 0 0 1-5-5v-7a5 5 0 0 1 5-5Z" fill="${SAGE}"/>` +
  `<path d="M12 16.5h12a5.5 5.5 0 0 1 5.5 5.5v8.5a5.5 5.5 0 0 1-5.5 5.5h-6l-5.5 4v-4H12A5.5 5.5 0 0 1 6.5 30.5V22A5.5 5.5 0 0 1 12 16.5Z" fill="${FOREST}" stroke="${DAY}" stroke-width="2"/>` +
  `<path d="${letters}" fill="none" stroke="${WHITE}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;

export const LANG_ART = { en: speak(EN), fr: speak(FR) } as const;
