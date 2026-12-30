import React from 'react';
import clsx from 'clsx';
import { haptic, Icon, IconName, Tip } from '../../ui/core';

type Variant = 'primary' | 'tonal' | 'outline' | 'ghost' | 'light' | 'danger';
type Size = 'sm' | 'md' | 'lg';
export type ButtonState = 'idle' | 'loading' | 'done';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Shorthand for state="loading". */
  isLoading?: boolean;
  /** The spinner turns into a tick when the action succeeds. */
  state?: ButtonState;
  icon?: IconName;
  iconRight?: IconName;
  full?: boolean;
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-primary-on',
  tonal: 'bg-tonal text-ink',
  outline: 'border-[1.5px] border-line text-ink hover:border-muted',
  ghost: 'text-ink',
  light: 'bg-white text-black',
  // Three colours only: a destructive action is solid ink and always says what it does.
  danger: 'bg-ink text-bg',
};

const SIZES: Record<Size, string> = {
  sm: 'h-10 px-4 text-sm gap-1.5',
  md: 'h-12 px-6 text-base gap-2',
  lg: 'h-14 px-8 text-base gap-2',
};

/** PayPal-style pill: bold label, spring press, and a spinner that morphs into a tick. */
export function Button({
  variant = 'primary',
  size = 'md',
  isLoading,
  state,
  icon,
  iconRight,
  full,
  children,
  className,
  disabled,
  onClick,
  type = 'button',
  ...props
}: ButtonProps) {
  const s: ButtonState = state ?? (isLoading ? 'loading' : 'idle');
  const busy = s !== 'idle';
  const iconSize = size === 'sm' ? 18 : 20;
  return (
    <button
      type={type}
      className={clsx(
        'press inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-semibold tracking-body',
        'disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        full && 'w-full',
        className,
      )}
      disabled={disabled || busy}
      aria-busy={s === 'loading'}
      onClick={(e) => {
        if (variant === 'primary' || variant === 'danger') haptic();
        onClick?.(e);
      }}
      {...props}
    >
      <span className={clsx('inline-flex items-center gap-[inherit]', busy && 'invisible')}>
        {icon && <Icon name={icon} size={iconSize} />}
        {children}
        {iconRight && <Icon name={iconRight} size={iconSize} />}
      </span>
      {s === 'loading' && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span
            className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent"
            role="status"
          />
        </span>
      )}
      {s === 'done' && (
        <span className="absolute inset-0 flex animate-pop items-center justify-center">
          <Icon name="check" size={24} />
        </span>
      )}
    </button>
  );
}

interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Read aloud and shown as a styled tooltip. */
  label: string;
  variant?: 'ghost' | 'tonal' | 'primary' | 'light';
  size?: 'sm' | 'md';
  badge?: number;
  tipSide?: 'top' | 'bottom' | 'right';
  tip?: boolean;
}

const ICON_VARIANTS = {
  ghost: 'text-ink',
  tonal: 'bg-tonal text-ink',
  primary: 'bg-primary text-primary-on',
  light: 'text-white',
};

/** A round icon button with a styled tooltip and an optional count badge. */
export function IconButton({
  icon,
  label,
  variant = 'ghost',
  size = 'md',
  badge,
  tipSide = 'bottom',
  tip = true,
  className,
  ...props
}: IconButtonProps) {
  return (
    <Tip label={label} side={tipSide} show={tip}>
      <button
        type="button"
        aria-label={label}
        className={clsx(
          'press inline-flex shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40',
          size === 'sm' ? 'h-9 w-9' : 'h-11 w-11',
          ICON_VARIANTS[variant],
          className,
        )}
        {...props}
      >
        <Icon name={icon} size={size === 'sm' ? 18 : 22} />
        {badge ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sage px-1 text-[11px] font-bold tabular-nums text-black">
            {badge > 99 ? '99+' : badge}
          </span>
        ) : null}
      </button>
    </Tip>
  );
}
