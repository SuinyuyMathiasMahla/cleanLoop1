import React from 'react';
import { Icon, IconName } from '../../ui/core';
import { Button } from './Button';
import { useT } from '../../i18n';

interface Props {
  title: string;
  description?: string;
  icon?: IconName;
  action?: React.ReactNode;
}

/** Says what will appear here and offers the next step, never a blank panel. */
export function EmptyState({ title, description, icon = 'box', action }: Props) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card bg-surface px-6 py-14 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-bg text-ink">
        <Icon name={icon} size={30} />
      </div>
      <h3 className="h2">{title}</h3>
      {description && (
        <p className="mt-2 max-w-md text-balance text-base leading-relaxed text-muted">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** When the list could not load: say so and offer a retry, never "nothing here yet". */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const tr = useT();
  return (
    <EmptyState
      icon="offline"
      title={tr.common.loadFailed}
      description={tr.common.error}
      action={
        <Button variant="tonal" icon="refresh" onClick={onRetry}>
          {tr.common.retry}
        </Button>
      }
    />
  );
}
