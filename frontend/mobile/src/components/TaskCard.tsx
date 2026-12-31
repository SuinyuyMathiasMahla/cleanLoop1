import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Task } from '@/services/api';
import { Card } from '@/ui/blocks';
import { Button } from '@/ui/Button';
import { Icon, Press, T } from '@/ui/core';
import { useGrid } from '@/ui/grid';
import { useCurrentTask } from '@/store/taskStore';
import { useTheme } from '@/theme/theme';
import { brand, font, radius, space } from '@/theme/tokens';
import { formatDate, formatTime, useT } from '@/i18n';
import { isOpen, isOverdue, taskIdOf } from '@/utils/tasks';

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

/** Work that should go first. Medium and low say nothing, so the marked ones stand out. */
export function PriorityTag({ task }: { task: Task }) {
  const tr = useT();
  const c = useTheme();
  if (!isOpen(task) || (task.priority !== 'urgent' && task.priority !== 'high')) return null;
  const urgent = task.priority === 'urgent';
  const color = urgent ? c.onPrimary : c.ink;
  return (
    <View
      style={[
        styles.tag,
        styles.meta,
        urgent ? { backgroundColor: c.primary } : { borderWidth: 1, borderColor: c.line },
      ]}
    >
      <Icon name="flag" size={14} color={color} />
      <T v="caption" color={color} style={{ fontFamily: font.semibold }}>
        {tr.crew.priority[task.priority]}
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
      accessibilityLabel={[
        task.title,
        tr.crew.taskStatus[task.status],
        isOpen(task) && (task.priority === 'urgent' || task.priority === 'high')
          ? tr.crew.priority[task.priority]
          : '',
      ]
        .filter(Boolean)
        .join(', ')}
      style={{ gap: 8, flexGrow: 1 }}
    >
      <View style={styles.top}>
        <View style={[styles.meta, { flexWrap: 'wrap', flexShrink: 1 }]}>
          <TaskStatusTag task={task} />
          <PriorityTag task={task} />
        </View>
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

/** The one task to do now: what it is, where and when, its site, and the page's one key. */
export function NextTaskField({
  title,
  more,
  onMore,
  task,
  photo,
  onPress,
}: {
  title: string;
  more?: string;
  onMore?: () => void;
  task: Task;
  photo?: string | null;
  onPress: () => void;
}) {
  const tr = useT();
  const c = useTheme();
  const { width, beside } = useGrid();
  const side = beside ? Math.min(400, Math.round(width * 0.36)) : 104;
  const go = (
    <Button
      label={task.status === 'in_progress' ? tr.crew.continue : tr.crew.open}
      icon="arrowRight"
      variant="light"
      onPress={onPress}
      full={!beside}
      style={{ marginTop: beside ? space.lg : 0 }}
    />
  );
  return (
    <View style={{ gap: beside ? space.xl : space.lg }}>
      <View style={[styles.top, { gap: space.lg, minHeight: 44 }]}>
        <T v="title" muted accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </T>
        {more ? (
          <Press onPress={onMore} accessibilityRole="link" style={styles.link}>
            <T v="label" style={{ textDecorationLine: 'underline' }}>
              {more}
            </T>
          </Press>
        ) : null}
      </View>
      <View style={styles.nextRow}>
        <View style={{ flex: 1, gap: space.sm, alignItems: 'flex-start' }}>
          <T v={beside ? 'display' : 'h1'}>{task.title}</T>
          <T v="body" muted>
            {[
              task.addresses?.[0],
              `${isOverdue(task) ? tr.crew.overdue : formatDate(tr, task.scheduledAt)}, ${formatTime(tr, task.scheduledAt)}`,
              task.priority === 'urgent' || task.priority === 'high'
                ? tr.crew.priority[task.priority]
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </T>
          {beside ? go : null}
        </View>
        {photo ? (
          <Image
            source={{ uri: photo }}
            accessible={false}
            style={{
              width: side,
              height: beside ? side / 1.5 : side,
              borderRadius: beside ? radius.card : radius.md,
              backgroundColor: c.surface2,
            }}
          />
        ) : null}
      </View>
      {beside ? null : go}
    </View>
  );
}

/** How much of the work given is done: one line, one bar, and what is left. */
export function WorkDone({
  label,
  done,
  all,
  rate,
  large,
}: {
  label?: string;
  done: number;
  all: number;
  /** Share finished on time, already null while there are too few to say. */
  rate?: number | null;
  /** As the headline of a page's field. */
  large?: boolean;
}) {
  const tr = useT();
  const c = useTheme();
  const { beside } = useGrid();
  const headline = done === all ? tr.crew.allDone(all) : tr.crew.doneOf(done, all);
  const rest = [
    done < all ? tr.crew.stillOpen(all - done) : '',
    rate == null ? '' : tr.crew.rate(rate),
  ].filter(Boolean);
  return (
    <View
      accessible
      accessibilityLabel={[label, headline, ...rest].filter(Boolean).join('. ')}
      style={{ gap: large ? space.lg : space.md, maxWidth: large ? 560 : undefined }}
    >
      <View style={{ gap: 2 }}>
        {label ? (
          <T v="small" muted>
            {label}
          </T>
        ) : null}
        <T v={large ? (beside ? 'display' : 'h1') : 'h2'}>{headline}</T>
      </View>
      <View style={[styles.track, { backgroundColor: large ? c.barOff : c.line }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${(done / all) * 100}%`,
              backgroundColor: large ? brand.sage : c.primary,
            },
          ]}
        />
      </View>
      {rest.length ? (
        <T v="small" muted>
          {rest.join(' · ')}
        </T>
      ) : null}
    </View>
  );
}

/** The task under way, one tap from any other tab, like the song that is playing. */
export function NowBar() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const task = useCurrentTask();
  if (!task) return null;
  return (
    <Press
      onPress={() => router.navigate(`/(crew)/task/${taskIdOf(task)}`)}
      accessibilityRole="button"
      accessibilityLabel={`${tr.crew.now}: ${task.title}`}
      style={[styles.now, { backgroundColor: c.primary, shadowColor: c.shadow }]}
    >
      <Icon name="broom" size={24} color={c.onPrimary} />
      <View style={{ flex: 1 }}>
        <T v="caption" color={c.onPrimary} style={{ opacity: 0.86 }}>
          {tr.crew.now}
        </T>
        <T v="label" color={c.onPrimary} numberOfLines={1}>
          {task.title}
        </T>
      </View>
      <Icon name="chevronRight" size={20} color={c.onPrimary} />
    </Press>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  link: { minHeight: 44, justifyContent: 'center' },
  now: {
    width: 332,
    maxWidth: '94%',
    height: 60,
    paddingHorizontal: 18,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 10,
  },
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
