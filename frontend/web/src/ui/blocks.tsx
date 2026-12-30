import React from 'react';
import clsx from 'clsx';
import { Icon, IconName, Tip } from './core';

/** The top of every page: a small overline, a heavy title, one line, and the actions. */
export function PageHead({
  overline,
  title,
  sub,
  actions,
}: {
  overline?: string;
  title: string;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {overline && <p className="eyebrow mb-2">{overline}</p>}
        <h1 className="h1">{title}</h1>
        {sub && <p className="mt-2 text-base text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={clsx(
        'mx-auto w-full max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Card({
  children,
  className,
  flush,
}: {
  children: React.ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={clsx('rounded-card bg-surface', !flush && 'p-5 sm:p-6', className)}>
      {children}
    </section>
  );
}

export function CardHead({
  title,
  sub,
  action,
  icon,
}: {
  title: string;
  sub?: string;
  action?: React.ReactNode;
  icon?: IconName;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-2 pt-5 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <Icon name={icon} size={22} />}
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-head">{title}</h2>
          {sub && <p className="text-sm text-muted">{sub}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

type Tone = 'error' | 'info' | 'success' | 'warn';
const TONES: Record<Tone, { cls: string; icon: IconName }> = {
  error: { cls: 'border-[1.5px] border-ink bg-bg text-ink', icon: 'danger' },
  warn: { cls: 'bg-surface text-ink', icon: 'lock' },
  info: { cls: 'bg-surface text-ink', icon: 'info' },
  success: { cls: 'bg-sage text-black', icon: 'checkCircle' },
};

/** A one-line message across the page, with an optional action. */
export function Banner({
  tone = 'info',
  children,
  action,
  icon,
}: {
  tone?: Tone;
  children: React.ReactNode;
  action?: React.ReactNode;
  icon?: IconName;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={clsx(
        'flex flex-wrap items-center gap-3 rounded-field px-4 py-3 text-sm font-medium',
        TONES[tone].cls,
      )}
    >
      <Icon name={icon ?? TONES[tone].icon} size={20} />
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  );
}

/** A big number with its label. On phones it is one slim line, so figures never push the list down. */
export function NumberTile({
  value,
  label,
  hint,
  loading,
  tip,
  strong,
}: {
  value: React.ReactNode;
  label: string;
  hint?: string;
  loading?: boolean;
  tip?: string;
  strong?: boolean;
}) {
  const body = (
    <div
      className={clsx(
        'flex h-full items-center justify-between gap-3 rounded-field px-5 py-3 sm:block sm:rounded-card sm:p-5',
        strong ? 'bg-hero text-hero-on' : 'bg-surface',
      )}
    >
      <p className={clsx('text-sm font-semibold', strong ? 'text-white/80' : 'text-muted')}>
        {label}
      </p>
      {loading ? (
        <div className="skeleton h-7 w-12 sm:mt-3 sm:h-10 sm:w-16" />
      ) : (
        <p className="text-2xl font-extrabold sm:mt-2 sm:text-[40px] leading-none tracking-display tabular-nums">
          {value}
        </p>
      )}
      {hint && (
        <p
          className={clsx(
            'hidden text-xs sm:mt-2 sm:block',
            strong ? 'text-white/70' : 'text-muted',
          )}
        >
          {hint}
        </p>
      )}
    </div>
  );
  return tip ? (
    <Tip label={tip} className="block w-full">
      <div className="w-full" tabIndex={0}>
        {body}
      </div>
    </Tip>
  ) : (
    body
  );
}

/** A row of pills where one is chosen. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName; tip?: string }[];
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-surface p-1">
      {options.map((o) => {
        const on = o.value === value;
        const btn = (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.tip ?? o.label}
            onClick={() => onChange(o.value)}
            className={clsx(
              'press inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors duration-200 ease-effects',
              size === 'sm' ? 'h-8 min-w-8 px-2.5 text-xs' : 'h-10 min-w-10 px-3.5 text-sm',
              on ? 'bg-bg text-ink shadow-float' : 'text-muted hover:text-ink',
            )}
          >
            {o.icon && <Icon name={o.icon} size={size === 'sm' ? 16 : 18} />}
            {o.label && <span>{o.label}</span>}
          </button>
        );
        return o.tip ? (
          <Tip key={o.value} label={o.tip} side="bottom">
            {btn}
          </Tip>
        ) : (
          btn
        );
      })}
    </div>
  );
}

export function Chip({
  label,
  on,
  count,
  onClick,
  icon,
}: {
  label: string;
  on?: boolean;
  count?: number;
  onClick: () => void;
  icon?: IconName;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={clsx(
        'press inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors duration-200 ease-effects',
        on ? 'bg-ink text-bg' : 'bg-surface text-ink hover:bg-surface2',
      )}
    >
      {icon && <Icon name={icon} size={16} />}
      {label}
      {count !== undefined && (
        <span className={clsx('tabular-nums', on ? 'text-bg/70' : 'text-muted')}>{count}</span>
      )}
    </button>
  );
}

/** A thin progress bar, as PayPal shows plans. */
export function Bar({
  value,
  className,
  tone = 'primary',
}: {
  value: number;
  className?: string;
  tone?: 'primary' | 'light';
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={clsx(
        'h-1.5 overflow-hidden rounded-full',
        tone === 'light' ? 'bg-white/20' : 'bg-surface2',
        className,
      )}
      role="presentation"
    >
      <div
        className={clsx(
          'h-full rounded-full transition-[width] duration-500 ease-effects',
          tone === 'light' ? 'bg-sage' : 'bg-primary',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Avatar({
  name,
  size = 40,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const initials =
    (name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?';
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-sage font-bold text-black',
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/**
 * A list with columns: every row is its own card with space around it. When there is no
 * room for the columns, each row stacks into a card that names its values, so nothing
 * scrolls sideways or gets cut off. The switch follows the space the table has, not the
 * window; its width is in index.css. Rows are plain <tr> elements holding <Td> cells.
 */
export function Table({
  head,
  children,
  wide,
}: {
  head: string[];
  children: React.ReactNode;
  /** For rows that need more room before the columns fit. */
  wide?: boolean;
}) {
  const rows = React.Children.toArray(children) as React.ReactElement<{
    children: React.ReactNode;
  }>[];
  return (
    <div className={clsx('row-table', wide && 'row-table-wide')}>
      {/* The roles are spelled out because stacked rows are no longer table boxes. */}
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            {head.map((h, i) => (
              <th key={i} role="columnheader" scope="col" className="eyebrow whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) =>
            React.cloneElement(row as React.ReactElement, {
              role: 'row',
              children: (React.Children.toArray(row.props.children) as React.ReactElement[]).map(
                (cell, i, cells) =>
                  React.cloneElement(cell, {
                    // The first cell says what the row is and the last holds its actions
                    label: i > 0 && i < cells.length - 1 ? head[i] : undefined,
                  }),
              ),
            }),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Td({
  children,
  className,
  label,
}: {
  children?: React.ReactNode;
  className?: string;
  /** The column's name, given by Table. */
  label?: string;
}) {
  return (
    <td role="cell" className={className}>
      {label && (
        <span aria-hidden="true" className="cell-label">
          {label}
        </span>
      )}
      <div className="min-w-0">{children}</div>
    </td>
  );
}
