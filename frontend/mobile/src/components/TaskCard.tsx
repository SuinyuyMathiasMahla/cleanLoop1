import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Task } from '@/services/api';
import { Card } from '@/ui/blocks';
import { Button } from '@/ui/Button';
import { Icon, Press, T } from '@/ui/core';
import { useCurrentTask } from '@/store/taskStore';
import { useTheme } from '@/theme/theme';
import { brand, font, radius } from '@/theme/tokens';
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
      style={{ gap: 8 }}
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

/** The one task to do now, with a photo of the site and one key. */
export function NextTaskCard({
  task,
  photo,
  onPress,
}: {
  task: Task;
  photo?: string | null;
  onPress: () => void;
}) {
  const tr = useT();
  const c = useTheme();
  return (
    <View style={[styles.next, { backgroundColor: c.hero }]}>
      {photo ? <Image source={{ uri: photo }} style={styles.nextPhoto} /> : null}
      <View style={{ padding: 18, gap: 6 }}>
        <T v="small" color={brand.sage}>
          {isOverdue(task) ? tr.crew.overdue : formatDate(tr, task.scheduledAt)} ·{' '}
          {formatTime(tr, task.scheduledAt)}
          {task.priority === 'urgent' || task.priority === 'high'
            ? ` · ${tr.crew.priority[task.priority]}`
            : ''}
        </T>
        <T v="h2" color={c.onHero}>
          {task.title}
        </T>
        {task.addresses?.[0] ? (
          <View style={styles.meta}>
            <Icon name="pin" size={18} color={c.onHero} />
            <T v="body" color={c.onHero} style={{ flex: 1 }}>
              {task.addresses[0]}
            </T>
          </View>
        ) : null}
        <Button
          label={task.status === 'in_progress' ? tr.crew.continue : tr.crew.open}
          icon="arrowRight"
          variant="light"
          onPress={onPress}
          style={{ marginTop: 10 }}
          full
        />
      </View>
    </View>
  );
}

/** How much of the work given is done: one line, one bar, and what is left. */
export function WorkCard({
  label,
  done,
  all,
  rate,
  strong,
  onPress,
}: {
  label: string;
  done: number;
  all: number;
  /** Share finished on time, already null while there are too few to say. */
  rate?: number | null;
  strong?: boolean;
  onPress?: () => void;
}) {
  const tr = useT();
  const c = useTheme();
  const fg = strong ? c.onHero : c.ink;
  const soft = strong ? c.onHero : c.muted;
  const headline = done === all ? tr.crew.allDone(all) : tr.crew.doneOf(done, all);
  const rest = [
    done < all ? tr.crew.stillOpen(all - done) : '',
    rate == null ? '' : tr.crew.rate(rate),
  ].filter(Boolean);
  return (
    <Card
      tone={strong ? 'hero' : 'surface'}
      onPress={onPress}
      accessibilityLabel={[label, headline, ...rest].join('. ')}
      style={{ gap: 12 }}
    >
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="small" color={soft}>
            {label}
          </T>
          <T v={strong ? 'h1' : 'h2'} color={fg}>
            {headline}
          </T>
        </View>
        {onPress ? <Icon name="chevronRight" size={20} color={c.muted} /> : null}
      </View>
      <View style={[styles.track, { backgroundColor: strong ? 'rgba(255,255,255,0.18)' : c.line }]}>
        <View
          style={[
            styles.fill,
            { width: `${(done / all) * 100}%`, backgroundColor: strong ? brand.sage : c.primary },
          ]}
        />
      </View>
      {rest.length ? (
        <T v="small" color={soft}>
          {rest.join(' · ')}
        </T>
      ) : null}
    </Card>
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
  next: { borderRadius: radius.card, overflow: 'hidden' },
  nextPhoto: { width: '100%', height: 150, backgroundColor: brand.forest },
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
