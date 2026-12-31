import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { haptic, Icon, IconName } from './core';
import { Button, type ButtonState, IconButton } from '../components/common/Button';

export interface MenuOption<K extends string> {
  key: K;
  label: string;
  icon?: IconName;
}

interface TriggerProps {
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
  onClick: () => void;
}

/** A button of any kind and the small list it opens. With a `value`, one item is ticked. */
function Dropdown<K extends string>({
  label,
  value,
  options,
  onPick,
  trigger,
}: {
  label: string;
  value?: K;
  options: MenuOption<K>[];
  onPick: (key: K) => void;
  trigger: (props: TriggerProps, open: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const items = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
  const close = () => {
    setOpen(false);
    root.current?.querySelector('button')?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const all = list.current;
    (
      all?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ?? all?.querySelector('button')
    )?.focus();
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  function onKeyDown(e: KeyboardEvent) {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const go: Record<string, number> = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    };
    if (e.key in go) {
      e.preventDefault();
      all[go[e.key]]?.focus();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') setOpen(false);
  }

  return (
    <div ref={root} className="relative">
      {trigger(
        {
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          onClick: () => setOpen((o) => !o),
        },
        open,
      )}
      {open && (
        <div
          ref={list}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className="canvas absolute right-0 top-full z-50 mt-2 w-52 origin-top-right animate-menu rounded-[20px] border border-line bg-bg p-1.5 shadow-float dark:bg-surface2"
        >
          {options.map((o) => {
            const on = o.key === value;
            return (
              <button
                key={o.key}
                type="button"
                role={value === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={value === undefined ? undefined : on}
                tabIndex={-1}
                onClick={() => {
                  haptic();
                  close();
                  if (!on) onPick(o.key);
                }}
                className={clsx(
                  'press flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-sm font-semibold text-ink',
                  on && 'bg-tonal',
                )}
              >
                {o.icon && <Icon name={o.icon} size={20} className={on ? '' : 'text-muted'} />}
                <span className="flex-1 truncate">{o.label}</span>
                {on && <Icon name="check" size={18} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** An icon button that opens a small dropdown where one option is chosen. */
export function IconMenu<K extends string>({
  icon,
  label,
  value,
  options,
  onChange,
}: {
  icon: IconName;
  label: string;
  value: K;
  options: MenuOption<K>[];
  onChange: (key: K) => void;
}) {
  const current = options.find((o) => o.key === value)?.label;
  return (
    <Dropdown
      label={label}
      value={value}
      options={options}
      onPick={onChange}
      trigger={(props, open) => (
        <IconButton
          icon={icon}
          label={`${label}, ${current}`}
          tip={!open}
          className={open ? 'bg-surface2' : 'bg-surface'}
          {...props}
        />
      )}
    />
  );
}

/** A labelled button that opens a list of things to do. */
export function ButtonMenu<K extends string>({
  icon,
  label,
  options,
  onPick,
  variant = 'tonal',
  state,
  disabled,
}: {
  icon: IconName;
  label: string;
  options: MenuOption<K>[];
  onPick: (key: K) => void;
  variant?: 'primary' | 'tonal';
  state?: ButtonState;
  disabled?: boolean;
}) {
  return (
    <Dropdown
      label={label}
      options={options}
      onPick={onPick}
      trigger={(props) => (
        <Button
          size="sm"
          variant={variant}
          icon={icon}
          iconRight={disabled ? undefined : 'chevronDown'}
          state={state}
          disabled={disabled}
          {...props}
        >
          {label}
        </Button>
      )}
    />
  );
}
