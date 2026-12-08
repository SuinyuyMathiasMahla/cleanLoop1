import React from 'react';
import { Icon, IconName } from '../../ui/core';

const ICONS: Record<string, IconName> = {
  overflow: 'bin',
  illegal_dumping: 'dump',
  dumping: 'dump',
  damaged_bin: 'trash',
  missed_collection: 'calendar',
};

/** Icon for a report type; the project uses icons, never emoji, in UI text. */
export function ReportTypeIcon({
  type,
  size = 20,
  className,
}: {
  type: string;
  size?: number;
  className?: string;
}) {
  return <Icon name={ICONS[type] ?? 'pin'} size={size} className={className} />;
}
