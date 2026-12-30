// The portal's three colours for paper and spreadsheets, always in the light theme.
export const COLORS = {
  forest: '#1E3527',
  sage: '#A7B9A0',
  surface: '#F1F4EF',
  line: '#DCE3D8',
  muted: '#4A5A4F',
  white: '#FFFFFF',
  black: '#000000',
} as const;

interface Fill {
  bg: string;
  text: string;
  border?: string;
}

/** The same fills as StatusBadge, so a status looks the same on screen and on paper. */
export function statusFill(status: string): Fill {
  switch (status) {
    case 'pending':
    case 'overdue':
      return { bg: COLORS.black, text: COLORS.white };
    case 'assigned':
    case 'scheduled':
      return { bg: COLORS.sage, text: COLORS.black };
    case 'in_progress':
      return { bg: COLORS.forest, text: COLORS.white };
    case 'resolved':
    case 'completed':
      return { bg: COLORS.white, text: COLORS.forest, border: COLORS.forest };
    default:
      return { bg: COLORS.line, text: COLORS.muted };
  }
}

const point = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(24 + r * Math.cos(a)).toFixed(2)} ${(24 + r * Math.sin(a)).toFixed(2)}`;
};

/** The ring and the wordmark on forest, drawn at four times their size to print sharply. */
export async function logoPng(): Promise<{ blob: Blob; width: number; height: number }> {
  const width = 150;
  const height = 36;
  const scale = 4;
  await Promise.all([
    document.fonts.load('500 24px Figtree'),
    document.fonts.load('800 24px Figtree'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const g = canvas.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = COLORS.forest;
  g.fillRect(0, 0, width, height);

  g.lineCap = 'round';
  g.save();
  g.translate(0, 0);
  g.scale(height / 48, height / 48);
  g.lineWidth = 7;
  [-66, 24, 114, 204].forEach((from, i) => {
    g.strokeStyle = i === 0 ? COLORS.sage : COLORS.white;
    g.stroke(new Path2D(`M${point(11.5, from - 4)} A11.5 11.5 0 0 1 ${point(11.5, from + 46)}`));
  });
  g.restore();

  const size = 24;
  const base = 26;
  let x = height + 1;
  g.fillStyle = COLORS.white;
  g.strokeStyle = COLORS.white;
  const word = (text: string, weight: number) => {
    g.font = `${weight} ${size}px Figtree, sans-serif`;
    g.fillText(text, x, base);
    x += g.measureText(text).width - 0.4;
  };
  word('clean', 500);
  word('l', 800);
  const unit = (size * 1.1) / 30;
  g.lineWidth = 3 * unit;
  for (const cx of [10.2, 19.8]) {
    g.beginPath();
    g.arc(x + cx * unit, base - 7.2 * unit, 6.3 * unit, 0, Math.PI * 2);
    g.stroke();
  }
  x += size * 1.1;
  word('p', 800);

  const blob = await new Promise<Blob>((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(new Error('The logo was not drawn'))), 'image/png'),
  );
  return { blob, width, height };
}
