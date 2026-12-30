import React from 'react';
import clsx from 'clsx';
import type { Priority } from '../../store/reportStore';
import { useT } from '../../i18n';
import { Icon } from '../../ui/core';

/** Marks work that should go first. Medium and low say nothing, so the marked ones stand out. */
export function PriorityTag({
  priority,
  size = 'sm',
}: {
  priority?: Priority;
  size?: 'sm' | 'md';
}) {
  const tr = useT();
  if (priority !== 'urgent' && priority !== 'high') return null;
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-semibold',
        priority === 'urgent' ? 'bg-ink text-bg' : 'border-[1.5px] border-line',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-sm',
      )}
    >
      <Icon name="flag" size={size === 'sm' ? 14 : 16} />
      {tr.priority[priority]}
    </span>
  );
}
