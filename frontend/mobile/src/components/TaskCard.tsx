import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Task } from '@/services/api';
import { Card } from '@/ui/blocks';
import { Icon, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, font, radius } from '@/theme/tokens';
import { formatDate, formatTime, useT } from '@/i18n';
import { isOverdue } from '@/utils/tasks';

export function TaskStatusTag({ task }: { task: Task }) {
  const tr = useT();
  const c = useTheme();
  const overdue = isOverdue(task);
  const key = overdue ? 'overdue' : task.status;
  const strong = overdue || task.status === 'in_progress';
  return (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: strong
            ? c.primary
            : task.status === 'completed'
              ? brand.sage
              : c.surface2,
        },
      ]}
    >
      <T
        v="caption"
        color={strong ? c.onPrimary : task.status === 'completed' ? brand.black : c.ink}
        style={{ fontFamily: font.semibold }}
      >
        {tr.crew.taskStatus[key] ?? key}
      </T>
    </View>
  );
}

/** A task as one card: status, title, place, when and how many reports. */
export function TaskCard({ task, onPress }: { task: Task; onPress: () => void }) {
  const tr = useT();
  const c = useTheme();
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${task.title}, ${tr.crew.taskStatus[task.status] ?? ''}`}
      style={{ gap: 8 }}
    >
      <View style={styles.top}>
        <TaskStatusTag task={task} />
        <Icon name="chevronRight" size={20} color={c.muted} />
      </View>
      <T v="title" numberOfLines={2}>
        {task.title}
      </T>
      {task.addresses?.[0] ? (
        <View style={styles.meta}>
          <Icon name="pin" size={16} color={c.muted} />
          <T v="small" muted numberOfLines={1} style={{ flex: 1 }}>
            {task.addresses[0]}
          </T>
        </View>
      ) : null}
      <View style={styles.metaRow}>
        <View style={styles.meta}>
          <Icon name="calendar" size={16} color={c.muted} />
          <T v="small" muted>
            {formatDate(tr, task.scheduledAt)} · {formatTime(tr, task.scheduledAt)}
          </T>
        </View>
        <View style={styles.meta}>
          <Icon name="document" size={16} color={c.muted} />
          <T v="small" muted>
            {tr.crew.reportsLinked((task.reportIds ?? []).length)}
          </T>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
});
