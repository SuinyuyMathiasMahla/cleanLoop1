import React from 'react';
import { Icon, IconName } from '../../ui/core';

interface Props {
  title: string;
  description?: string;
  icon?: IconName;
  action?: React.ReactNode;
}

/** Says what will appear here and offers the next step, never a blank panel. */
export function EmptyState({ title, description, icon = 'box', action }: Props) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-surface text-ink">
        <Icon name={icon} size={30} />
      </div>
      <h3 className="h2">{title}</h3>
      {description && (
        <p className="mt-2 max-w-sm text-base leading-relaxed text-muted">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
