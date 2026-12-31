import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Notification, Task } from '@/services/api';
import { useNotificationStore } from '@/store/notificationStore';
import { useReportStore } from '@/store/reportStore';
import { useCurrentTask, useTaskStore } from '@/store/taskStore';
import { HowCard } from './home';
import { Avatar } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { ThemeButton } from '@/ui/Switchers';
import { Cells } from '@/ui/Columns';
import { useGrid } from '@/ui/grid';
import { Button } from '@/ui/Button';
import { BeforeAfter, Card, Chip, Empty, Sheet, Skeleton } from '@/ui/blocks';
import { Icon, IconName, T } from '@/ui/core';
import { cardPhoto, Thumb } from './reports';
import { useTheme } from '@/theme/theme';
import { brand, font, space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { dayLabel, formatTime, timeAgo, useT } from '@/i18n';
import { alertId, AlertThread, alertThreads } from '@/utils/alerts';
import { AnyReport, afterPhoto, isCleaned, reportIdOf } from '@/utils/reports';
import { taskIdOf } from '@/utils/tasks';

const ICON: Record<string, IconName> = {
  task_assigned: 'tasks',
  task_updated: 'edit',
  report_new: 'send',
  report_resolved: 'checkCircle',
  task_overdue: 'clock',
  general: 'megaphone',
};

type Thread = AlertThread<Notification>;
type Filter = 'all' | 'unread' | 'report' | 'task' | 'city';

/**
 * Alerts as a list of conversations: one per report (or task), named after the place, with
 * the latest news and how much of it is unread. Opening one opens what it is about.
 */
export function AlertsView({ role }: { role: 'citizen' | 'crew' }) {
  const router = useRouter();
  const tr = useT();
  const { organisation } = useCity();
  const { gutter, beside, rows } = useGrid();
  const { height } = useWindowDimensions();
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    fetchNotifications,
    markRead,
    markAllRead,
    remove,
  } = useNotificationStore();
  const { myReports, publicReports, fetchMyReports } = useReportStore();
  const { tasks, fetchTasks } = useTaskStore();
  const current = useCurrentTask();
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<'city' | 'clear' | null>(null);
  const [clearing, setClearing] = useState(false);
  const about = role === 'crew' ? 'task' : 'report';

  const load = useCallback(() => {
    fetchNotifications();
    // The names and photos of the threads; without them the alert's own title is used
    if (about === 'report') fetchMyReports();
    else fetchTasks();
  }, [about, fetchNotifications, fetchMyReports, fetchTasks]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const threads = useMemo(() => alertThreads(notifications, about), [notifications, about]);
  const reports = useMemo(() => {
    const byId = new Map<string, AnyReport>();
    [...publicReports, ...myReports].forEach((r) => byId.set(reportIdOf(r), r));
    return byId;
  }, [myReports, publicReports]);
  const shows = (t: Thread, f: Filter) =>
    f === 'all' || (f === 'unread' ? t.unread > 0 : t.kind === f);
  const filters: Filter[] = ['all', 'unread', about, 'city'];
  const visible = threads.filter((t) => shows(t, filter));
  const city = threads.find((t) => t.kind === 'city');
  const read = notifications.filter((n) => n.read);

  function open(t: Thread) {
    t.items.filter((n) => !n.read).forEach((n) => markRead(alertId(n)));
    if (t.kind === 'city') setSheet('city');
    else if (t.kind === 'task') router.navigate(`/(crew)/task/${t.ref}`);
    else if (t.kind === 'report') router.navigate(`/(citizen)/report/${t.ref}`);
  }

  async function clearRead() {
    setClearing(true);
    for (const n of read) await remove(alertId(n));
    setClearing(false);
    setSheet(null);
  }

  const profile = role === 'crew' ? '/(crew)/tabs/profile' : '/(citizen)/tabs/profile';

  return (
    <FieldPage
      withNav
      withBar={role === 'crew' && !!current}
      actions={
        <>
          <ThemeButton />
          <Avatar onPress={() => router.navigate(profile)} />
        </>
      }
      refreshing={isLoading}
      onRefresh={load}
      field={
        <View style={styles.head}>
          <T v="h1" accessibilityRole="header" style={{ flexShrink: 1 }}>
            {tr.alerts.title}
          </T>
          {unreadCount > 0 ? (
            <Button
              label={tr.alerts.readAll}
              icon="check"
              variant="tonal"
              small
              onPress={markAllRead}
            />
          ) : null}
        </View>
      }
    >
      <View style={{ gap: space.lg }}>
        {isLoading && notifications.length === 0 ? (
          <Cells>
            {Array.from({ length: rows * 3 }, (_, i) => (
              <Skeleton key={i} height={84} r={24} />
            ))}
          </Cells>
        ) : notifications.length === 0 ? (
          <>
            <Empty
              icon={error ? 'offline' : 'bell'}
              beside={beside}
              title={error ? tr.alerts.loadFailed : tr.alerts.emptyTitle}
              body={
                error
                  ? tr.common.slow
                  : role === 'crew'
                    ? tr.alerts.emptyCrew
                    : tr.alerts.emptyCitizen
              }
              action={error ? tr.common.retry : role === 'citizen' ? tr.home.report : undefined}
              actionIcon={error ? undefined : 'camera'}
              onAction={error ? load : () => router.navigate('/(citizen)/tabs/report')}
            />
            {error || role === 'crew' ? null : <HowCard page />}
          </>
        ) : (
          <>
            {threads.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                accessibilityLabel={tr.alerts.filterLabel}
                style={{ marginHorizontal: -gutter }}
                contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}
              >
                {filters.map((f) => (
                  <Chip
                    key={f}
                    label={tr.alerts.filters[f]}
                    on={f === filter}
                    onPress={() => setFilter(f)}
                  />
                ))}
              </ScrollView>
            ) : null}

            {visible.length === 0 && filter !== 'all' ? (
              <Empty
                beside={beside}
                icon={filter === 'unread' ? 'check' : 'bell'}
                title={tr.alerts.noneTitle[filter]}
                body={tr.alerts.noneBody[filter]}
                action={tr.alerts.showAll}
                onAction={() => setFilter('all')}
              />
            ) : (
              <Cells>
                {visible.map((t) => (
                  <ThreadCard
                    key={t.key}
                    thread={t}
                    report={t.kind === 'report' ? reports.get(t.ref!) : undefined}
                    task={t.kind === 'task' ? tasks.find((x) => taskIdOf(x) === t.ref) : undefined}
                    onPress={() => open(t)}
                  />
                ))}
              </Cells>
            )}

            {read.length && filter === 'all' ? (
              <Button
                label={tr.alerts.clear}
                icon="broom"
                variant="tonal"
                onPress={() => setSheet('clear')}
                style={{ alignSelf: 'center' }}
              />
            ) : null}
          </>
        )}
      </View>

      <Sheet open={sheet === 'city'} onClose={() => setSheet(null)} title={organisation}>
        <ScrollView
          style={{ maxHeight: height * 0.6 }}
          contentContainerStyle={{ gap: space.md }}
          showsVerticalScrollIndicator={false}
        >
          {city?.items.map((n) => (
            <Card key={alertId(n)} style={{ gap: 4 }}>
              <T v="title">{n.title}</T>
              <T v="body">{n.body}</T>
              <T v="caption" muted style={{ marginTop: 4 }}>
                {dayLabel(tr, n.createdAt)} {formatTime(tr, n.createdAt)}
              </T>
            </Card>
          ))}
        </ScrollView>
      </Sheet>
      <Sheet open={sheet === 'clear'} onClose={() => setSheet(null)} title={tr.alerts.clearQ}>
        <View style={{ gap: space.md }}>
          <T v="body">{tr.alerts.clearBody(read.length)}</T>
          <Button
            label={tr.alerts.clear}
            onPress={clearRead}
            state={clearing ? 'loading' : 'idle'}
            full
          />
          <Button label={tr.common.cancel} variant="tonal" onPress={() => setSheet(null)} full />
        </View>
      </Sheet>
    </FieldPage>
  );
}

function ThreadCard({
  thread,
  report,
  task,
  onPress,
}: {
  thread: Thread;
  report?: AnyReport;
  task?: Task;
  onPress: () => void;
}) {
  const tr = useT();
  const { organisation } = useCity();
  const c = useTheme();
  const latest = thread.items[0];
  const fresh = thread.unread > 0;
  const name =
    thread.kind === 'city'
      ? organisation
      : (report?.address ?? task?.addresses?.[0] ?? task?.title ?? latest.title);
  // Good news gets its picture, until it has been seen
  const after = report && fresh && isCleaned(report) ? afterPhoto(report) : undefined;
  return (
    <Card
      onPress={onPress}
      style={{ padding: 12, gap: 12, flexGrow: 1 }}
      accessibilityLabel={`${name}. ${latest.body}${fresh ? `. ${tr.alerts.unread(thread.unread)}` : ''}`}
    >
      <View style={styles.row}>
        {report && cardPhoto(report) ? (
          <Thumb uri={cardPhoto(report)} size={56} round />
        ) : (
          <View
            style={[styles.avatar, { backgroundColor: thread.kind === 'city' ? c.hero : c.avatar }]}
          >
            <Icon
              name={ICON[latest.type] ?? 'bell'}
              size={24}
              color={thread.kind === 'city' ? brand.sage : c.onAvatar}
            />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.line}>
            <T v="title" numberOfLines={2} style={{ flex: 1 }}>
              {name}
            </T>
            <T v="caption" color={fresh ? c.ink : c.muted}>
              {timeAgo(tr, latest.createdAt)}
            </T>
          </View>
          <View style={styles.line}>
            <T
              v="small"
              color={fresh ? c.ink : c.muted}
              numberOfLines={2}
              style={[{ flex: 1 }, fresh && { fontFamily: font.medium }]}
            >
              {latest.body || latest.title}
            </T>
            {fresh ? (
              <View style={[styles.badge, { backgroundColor: c.primary }]}>
                <T v="caption" color={c.onPrimary} style={{ fontFamily: font.bold }}>
                  {thread.unread}
                </T>
              </View>
            ) : null}
          </View>
        </View>
      </View>
      {after ? <BeforeAfter before={report?.photoUrl} after={after} height={150} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
