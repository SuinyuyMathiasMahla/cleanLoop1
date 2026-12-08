import React, { forwardRef, useId, useState } from 'react';
import clsx from 'clsx';
import { Icon, IconName } from '../../ui/core';

// Outlined fields whose label floats into the outline on focus. An error shows once the
// person leaves the field (or after a failed submit) and clears as soon as the value is right.

interface Shared {
  label: string;
  error?: string;
  hint?: string;
  /** Show the error even before the field is touched, e.g. after a failed submit. */
  showError?: boolean;
}

function useFieldState(showError?: boolean, error?: string) {
  const [touched, setTouched] = useState(false);
  const shown = (touched || showError) && error ? error : undefined;
  return { shown, touch: () => setTouched(true) };
}

function Help({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (!error && !hint) return null;
  return (
    <p
      id={id}
      className={clsx(
        'mt-1.5 flex items-start gap-1.5 px-4 text-xs',
        error ? 'font-semibold text-ink' : 'text-muted',
      )}
      aria-live={error ? 'polite' : undefined}
    >
      {error && <Icon name="danger" size={14} className="mt-px" />}
      {error ?? hint}
    </p>
  );
}

const box = (shown?: string) =>
  clsx(
    'peer w-full rounded-field border-[1.5px] bg-bg text-base text-ink outline-none transition-[border-color,box-shadow] duration-200 ease-effects',
    'placeholder:text-transparent focus:border-primary focus:shadow-[0_0_0_1px_rgb(var(--primary))]',
    'disabled:cursor-not-allowed disabled:opacity-50',
    shown ? 'border-ink shadow-[0_0_0_1px_rgb(var(--ink))]' : 'border-line hover:border-muted',
  );

const ALWAYS_UP = new Set(['date', 'datetime-local', 'month', 'time']);

interface InputProps
  extends Shared, Omit<React.InputHTMLAttributes<HTMLInputElement>, 'placeholder'> {
  icon?: IconName;
  right?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, showError, icon, right, className, id, onBlur, type, ...props },
  ref,
) {
  const auto = useId();
  const fieldId = id ?? auto;
  const { shown, touch } = useFieldState(showError, error);
  return (
    <div className={className}>
      <div className="relative">
        {icon && (
          <Icon
            name={icon}
            size={20}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
        )}
        <input
          ref={ref}
          id={fieldId}
          type={type}
          placeholder=" "
          aria-invalid={!!shown}
          aria-describedby={shown || hint ? `${fieldId}-help` : undefined}
          className={clsx(box(shown), 'h-14 px-4', icon && 'pl-12', right && 'pr-12')}
          onBlur={(e) => {
            touch();
            onBlur?.(e);
          }}
          {...props}
        />
        <label
          htmlFor={fieldId}
          className={clsx('field-label', icon && 'with-icon', type && ALWAYS_UP.has(type) && 'up')}
        >
          {label}
          {props.required && <span aria-hidden="true"> *</span>}
        </label>
        {right && <div className="absolute right-2 top-1/2 -translate-y-1/2">{right}</div>}
      </div>
      <Help id={`${fieldId}-help`} error={shown} hint={hint} />
    </div>
  );
});

interface TextareaProps
  extends Shared, Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'placeholder'> {
  counter?: string;
}

export function Textarea({
  label,
  error,
  hint,
  showError,
  counter,
  className,
  id,
  onBlur,
  ...props
}: TextareaProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const { shown, touch } = useFieldState(showError, error);
  return (
    <div className={className}>
      <div className="relative">
        <textarea
          id={fieldId}
          placeholder=" "
          aria-invalid={!!shown}
          aria-describedby={shown || hint ? `${fieldId}-help` : undefined}
          className={clsx(box(shown), 'min-h-[7rem] resize-y px-4 pb-3 pt-4 leading-relaxed')}
          onBlur={(e) => {
            touch();
            onBlur?.(e);
          }}
          {...props}
        />
        <label htmlFor={fieldId} className="field-label area">
          {label}
          {props.required && <span aria-hidden="true"> *</span>}
        </label>
      </div>
      <div className="flex items-start justify-between gap-3">
        <Help id={`${fieldId}-help`} error={shown} hint={hint} />
        {counter && (
          <span className="mt-1.5 shrink-0 px-4 text-xs tabular-nums text-muted">{counter}</span>
        )}
      </div>
    </div>
  );
}

interface SelectProps extends Shared, React.SelectHTMLAttributes<HTMLSelectElement> {
  options: { value: string; label: string; disabled?: boolean }[];
  placeholder?: string;
}

export function Select({
  label,
  error,
  hint,
  showError,
  options,
  placeholder,
  className,
  id,
  onBlur,
  ...props
}: SelectProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const { shown, touch } = useFieldState(showError, error);
  return (
    <div className={className}>
      <div className="relative">
        <select
          id={fieldId}
          aria-invalid={!!shown}
          aria-describedby={shown || hint ? `${fieldId}-help` : undefined}
          className={clsx(box(shown), 'h-14 cursor-pointer appearance-none pl-4 pr-11')}
          onBlur={(e) => {
            touch();
            onBlur?.(e);
          }}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <label htmlFor={fieldId} className="field-label up">
          {label}
          {props.required && <span aria-hidden="true"> *</span>}
        </label>
        <Icon
          name="chevronDown"
          size={20}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted"
        />
      </div>
      <Help id={`${fieldId}-help`} error={shown} hint={hint} />
    </div>
  );
}

/** A compact pill select for table rows and toolbars (no floating label). */
export function PillSelect({
  label,
  options,
  className,
  ...props
}: {
  label: string;
  options: { value: string; label: string; disabled?: boolean }[];
} & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={clsx('relative inline-flex', className)}>
      <select
        aria-label={label}
        className="press h-10 w-full min-w-[150px] cursor-pointer appearance-none rounded-full bg-tonal pl-4 pr-9 text-sm font-semibold text-ink outline-none disabled:opacity-50"
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
      />
    </span>
  );
}
