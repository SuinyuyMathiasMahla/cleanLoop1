import React, { useCallback, useState } from 'react';
import clsx from 'clsx';
import { ICONS, IconName } from './icons';

export type { IconName };

/** A MingCute icon. It takes the text colour of its parent. */
export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/** A short vibration where the device supports it (most Android phones). */
export function haptic(pattern: number | number[] = 8) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // No vibration on this device.
  }
}

/** Shake a form after a failed submit, with a double buzz. */
export function useShake() {
  const [on, setOn] = useState(false);
  const shake = useCallback(() => {
    haptic([30, 40, 30]);
    setOn(false);
    requestAnimationFrame(() => setOn(true));
  }, []);
  return { shakeClass: on ? 'animate-shake' : '', onAnimationEnd: () => setOn(false), shake };
}

type Side = 'top' | 'bottom' | 'left' | 'right';
const SIDES: Record<Side, string> = {
  top: 'bottom-full left-1/2 mb-2 -translate-x-1/2 translate-y-1 group-hover/tip:translate-y-0 group-focus-within/tip:translate-y-0',
  bottom:
    'top-full left-1/2 mt-2 -translate-x-1/2 -translate-y-1 group-hover/tip:translate-y-0 group-focus-within/tip:translate-y-0',
  left: 'right-full top-1/2 mr-3 -translate-y-1/2 translate-x-1 group-hover/tip:translate-x-0 group-focus-within/tip:translate-x-0',
  right:
    'left-full top-1/2 ml-3 -translate-y-1/2 -translate-x-1 group-hover/tip:translate-x-0 group-focus-within/tip:translate-x-0',
};

/** A styled tooltip, shown on hover and keyboard focus (never the browser's own). */
export function Tip({
  label,
  side = 'top',
  children,
  className,
}: {
  label: string;
  side?: Side;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={clsx('group/tip relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className={clsx(
          'pointer-events-none absolute z-[60] whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-bg opacity-0 shadow-float',
          'transition-[opacity,transform] duration-200 ease-effects group-hover/tip:opacity-100 group-focus-within/tip:opacity-100',
          SIDES[side],
        )}
      >
        {label}
      </span>
    </span>
  );
}

export const initialsOf = (name?: string) =>
  (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';

export const shortId = (id?: string, n = 6) => (id ? id.slice(-n).toUpperCase() : '------');
