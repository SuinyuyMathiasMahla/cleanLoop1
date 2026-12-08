import React from 'react';
import clsx from 'clsx';

const pol = (r: number, a: number) =>
  [24 + r * Math.cos((a * Math.PI) / 180), 24 + r * Math.sin((a * Math.PI) / 180)]
    .map((v) => v.toFixed(2))
    .join(' ');

const ARCS: [number, number][] = [
  [-66, -24],
  [24, 66],
  [114, 156],
  [204, 246],
];

/** Logo B: the four-step ring with one step lit, as in the app. */
export function RingMark({
  size = 32,
  className,
  lit = 0,
}: {
  size?: number;
  className?: string;
  lit?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={clsx('shrink-0', className)}
    >
      {ARCS.map(([a, b], i) => (
        <path
          key={i}
          d={`M${pol(11.5, a - 4)} A11.5 11.5 0 0 1 ${pol(11.5, b + 4)}`}
          fill="none"
          stroke={i === lit ? 'var(--ring-lit, #A7B9A0)' : 'currentColor'}
          strokeWidth={7}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/** "cleanloop" with the linked double-o. */
export function Wordmark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <span
      className={clsx('inline-flex items-end leading-none tracking-display', className)}
      style={{ fontSize: size }}
      aria-label="cleanloop"
      role="img"
    >
      <span className="font-medium">clean</span>
      <span className="font-extrabold">l</span>
      <svg
        width={size * 1.1}
        height={size * 0.6}
        viewBox="0 0 30 16"
        aria-hidden="true"
        style={{ marginBottom: size * 0.04 }}
      >
        <circle cx={10.2} cy={8} r={6.3} fill="none" stroke="currentColor" strokeWidth={3} />
        <circle cx={19.8} cy={8} r={6.3} fill="none" stroke="currentColor" strokeWidth={3} />
      </svg>
      <span className="font-extrabold">p</span>
    </span>
  );
}
