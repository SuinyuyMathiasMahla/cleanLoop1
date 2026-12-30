import React from 'react';
import clsx from 'clsx';
import { useT } from '../../i18n';

export function LoadingSpinner({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const tr = useT();
  const sizes = { sm: 'h-4 w-4 border-2', md: 'h-6 w-6 border-2', lg: 'h-10 w-10 border-[3px]' };
  return (
    <div
      className={clsx(
        'animate-spin rounded-full border-current border-t-transparent',
        sizes[size],
        className,
      )}
      role="status"
      aria-label={tr.common.loading}
    />
  );
}

/** Shapes of the content to come, so the page does not jump when it loads. */
export function PageLoader({ height = 'h-64' }: { height?: string }) {
  return (
    <div className={clsx('space-y-3 p-5', height)}>
      <div className="skeleton h-6 w-1/3" />
      <div className="skeleton h-4 w-2/3" />
      <div className="skeleton h-[calc(100%-4rem)] w-full rounded-card" />
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-[20px] bg-surface px-5 py-4">
          <div className="skeleton h-10 w-10 shrink-0 !rounded-full" />
          {Array.from({ length: Math.max(1, cols - 1) }).map((_, j) => (
            <div key={j} className="skeleton h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}
