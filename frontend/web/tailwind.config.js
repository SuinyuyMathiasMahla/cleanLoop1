// CleanLoop admin portal: three colours (white or black by theme, Fako forest, sage) in
// PayPal's design language. Semantic colours come from CSS variables in index.css, so
// every class follows the light or dark theme without `dark:` variants.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        forest: '#1E3527',
        sage: '#A7B9A0',
        bg: v('bg'),
        ink: v('ink'),
        muted: v('muted'),
        surface: v('surface'),
        surface2: v('surface2'),
        line: v('line'),
        primary: { DEFAULT: v('primary'), on: v('on-primary') },
        hero: { DEFAULT: v('hero'), on: v('on-hero') },
        tonal: 'rgb(var(--primary) / 0.1)',
      },
      fontFamily: {
        sans: ['Figtree', 'system-ui', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
      borderRadius: { card: '24px', hero: '32px', field: '16px' },
      letterSpacing: { display: '-0.035em', head: '-0.025em', body: '-0.01em' },
      boxShadow: { float: '0 6px 24px rgb(12 24 16 / 0.12), 0 1px 3px rgb(12 24 16 / 0.08)' },
      transitionTimingFunction: {
        spring: 'cubic-bezier(.42,1.67,.21,.9)',
        effects: 'cubic-bezier(.34,.8,.34,1)',
      },
      keyframes: {
        shake: {
          '0%,100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-10px)' },
          '40%': { transform: 'translateX(10px)' },
          '60%': { transform: 'translateX(-6px)' },
          '80%': { transform: 'translateX(6px)' },
        },
        pop: {
          '0%': { transform: 'scale(.5)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        fade: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        sheet: {
          '0%': { transform: 'translateY(32px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        menu: {
          '0%': { transform: 'scale(.9)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        drawer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
      },
      animation: {
        shake: 'shake .4s cubic-bezier(.34,.8,.34,1)',
        pop: 'pop .35s cubic-bezier(.42,1.67,.21,.9)',
        shimmer: 'shimmer 1.4s linear infinite',
        fade: 'fade .2s cubic-bezier(.34,.8,.34,1)',
        sheet: 'sheet .45s cubic-bezier(.38,1.21,.22,1)',
        menu: 'menu .25s cubic-bezier(.38,1.21,.22,1)',
        drawer: 'drawer .35s cubic-bezier(.38,1.21,.22,1)',
      },
    },
  },
  plugins: [],
};
