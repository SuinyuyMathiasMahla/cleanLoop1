import React from 'react';
import clsx from 'clsx';
import { Icon, IconName } from '../../ui/core';
import { useT } from '../../i18n';

// Three colours only, so each status also has its own icon and fill: never colour alone.
const STYLE: Record<string, { cls: string; icon: IconName }> = {
  pending: { cls: 'bg-ink text-bg', icon: 'clock' },
  overdue: { cls: 'bg-ink text-bg', icon: 'danger' },
  assigned: { cls: 'bg-sage text-black', icon: 'crew' },
  scheduled: { cls: 'bg-sage text-black', icon: 'calendar' },
  in_progress: { cls: 'bg-forest text-white dark:ring-1 dark:ring-sage/50', icon: 'broom' },
  resolved: {
    cls: 'border-[1.5px] border-forest text-forest dark:border-sage dark:text-sage',
    icon: 'checkCircle',
  },
  completed: {
    cls: 'border-[1.5px] border-forest text-forest dark:border-sage dark:text-sage',
    icon: 'checkCircle',
  },
  active: {
    cls: 'border-[1.5px] border-forest text-forest dark:border-sage dark:text-sage',
    icon: 'checkCircle',
  },
  cancelled: { cls: 'bg-surface2 text-muted', icon: 'close' },
  inactive: { cls: 'bg-surface2 text-muted', icon: 'close' },
};

export function StatusBadge({ status, size = 'sm' }: { status: string; size?: 'sm' | 'md' }) {
  const tr = useT();
  const s = STYLE[status] ?? { cls: 'bg-surface2 text-muted', icon: 'info' as IconName };
  const label = (tr.status as Record<string, string>)[status] ?? status.replace(/_/g, ' ');
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-semibold',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-sm',
        s.cls,
      )}
    >
      <Icon name={s.icon} size={size === 'sm' ? 14 : 16} />
      {label}
    </span>
  );
}
