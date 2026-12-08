import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Notification } from '@/services/api';
import { useNotificationStore } from '@/store/notificationStore';
import { useReportStore } from '@/store/reportStore';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Button, IconButton } from '@/ui/Button';
import { BeforeAfter, Card, Empty, Skeleton } from '@/ui/blocks';
import { Icon, IconName, Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { dayLabel, formatTime, timeAgo, useT } from '@/i18n';
import { afterPhoto, reportIdOf } from '@/utils/reports';

const ICON: Record<string, IconName> = {
  task_assigned: 'tasks',
  task_updated: 'edit',
  report_new: 'send',
  report_resolved: 'checkCircle',
  task_overdue: 'clock',
  general: 'megaphone',
};

const idOf = (n: Notification) => n.notificationId ?? n.id;

/** Alerts, "photo cards first": the newest cleanup leads with its before and after. */
export function AlertsView({ role }: { role: 'citizen' | 'crew' }) {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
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
  const reports = useReportStore((s) => [...s.myReports, ...s.publicReports]);

  useFocusEffect(
    useCallback(() => {
      fetchNotifications();
    }, [fetchNotifications]),
  );

  const sorted = useMemo(
    () =>
      [...notifications].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [notifications],
  );
  const lead =
    role === 'citizen' ? sorted.find((n) => n.type === 'report_resolved' && n.reportId) : undefined;
  const leadReport = lead ? reports.find((r) => reportIdOf(r) === lead.reportId) : undefined;
  const city = sorted.filter((n) => n.type === 'general');
  const rest = sorted.filter((n) => n !== lead && n.type !== 'general');

  function open(n: Notification) {
    if (!n.read) markRead(idOf(n));
    if (role === 'crew' && n.taskId) router.navigate(`/(crew)/task/${n.taskId}`);
    else if (role === 'citizen' && n.reportId) router.navigate(`/(citizen)/report/${n.reportId}`);
  }

  const profile = role === 'crew' ? '/(crew)/tabs/profile' : '/(citizen)/tabs/profile';

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate(profile)} />}
      refreshing={isLoading}
      onRefresh={fetchNotifications}
    >
      <View style={{ gap: space.lg }}>
        <View style={styles.head}>
          <T v="h1" accessibilityRole="header">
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

        {isLoading && notifications.length === 0 ? (
          <View style={{ gap: space.md }}>
            <Skeleton height={230} r={24} />
            <Skeleton height={64} r={18} />
            <Skeleton height={64} r={18} />
          </View>
        ) : notifications.length === 0 ? (
          <Empty
            icon={error ? 'offline' : 'bell'}
            title={error ? tr.alerts.loadFailed : tr.alerts.emptyTitle}
            body={
              error
                ? tr.common.slow
                : role === 'crew'
                  ? tr.alerts.emptyCrew
                  : tr.alerts.emptyCitizen
            }
            action={error ? tr.common.retry : undefined}
            onAction={fetchNotifications}
          />
        ) : (
          <>
            {lead ? (
              <Card
                onPress={() => open(lead)}
                style={{ padding: 0, overflow: 'hidden' }}
                accessibilityLabel={lead.title}
              >
                <BeforeAfter
                  before={leadReport?.photoUrl}
                  after={leadReport ? afterPhoto(leadReport) : undefined}
                  height={170}
                  style={{ borderRadius: 0 }}
                />
                <View style={{ padding: 16, gap: 4 }}>
                  <T v="h2">{lead.title}</T>
                  <T v="small" muted>
                    {lead.body}
                    {leadReport?.likeCount ? ` · ${tr.alerts.thanks(leadReport.likeCount)}` : ''}
                  </T>
                  <T v="caption" muted>
                    {dayLabel(tr, lead.createdAt)} {formatTime(tr, lead.createdAt)}
                  </T>
                </View>
                {!lead.read ? (
                  <View style={[styles.dot, { backgroundColor: c.primary, top: 16, right: 16 }]} />
                ) : null}
              </Card>
            ) : null}

            {city.map((n) => (
              <Press
                key={idOf(n)}
                onPress={() => open(n)}
                style={[styles.city, { backgroundColor: c.hero }]}
                accessibilityRole="button"
              >
                <View style={[styles.cityIcon, { backgroundColor: brand.sage }]}>
                  <Icon name="megaphone" size={20} color={brand.black} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="title" color={c.onHero}>
                    {n.title || tr.alerts.city}
                  </T>
                  <T v="small" color={c.onHero} style={{ opacity: 0.88 }}>
                    {n.body}
                  </T>
                  <T v="overline" color={c.onHero} style={{ opacity: 0.75, marginTop: 6 }}>
                    {tr.alerts.cityMessage} · {timeAgo(tr, n.createdAt)}
                  </T>
                </View>
              </Press>
            ))}

            <View style={{ gap: space.sm }}>
              {rest.map((n) => (
                <View key={idOf(n)}>
                  <Press
                    onPress={() => open(n)}
                    style={[styles.row, { backgroundColor: n.read ? c.surface : c.surface2 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.title}. ${n.body}`}
                  >
                    <View style={[styles.rowIcon, { backgroundColor: c.avatar }]}>
                      <Icon name={ICON[n.type] ?? 'bell'} size={18} color={c.onAvatar} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T
                        v="label"
                        style={!n.read && { fontFamily: 'Jost_700Bold' }}
                        numberOfLines={2}
                      >
                        {n.title}
                      </T>
                      <T v="small" muted numberOfLines={2}>
                        {n.body}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 8 }}>
                      <T v="caption" muted>
                        {timeAgo(tr, n.createdAt)}
                      </T>
                      {!n.read ? (
                        <View
                          style={[styles.dot, { backgroundColor: c.primary, position: 'relative' }]}
                        />
                      ) : null}
                    </View>
                  </Press>
                  <View style={styles.dismiss}>
                    <IconButton
                      icon="x"
                      label={tr.alerts.dismiss}
                      variant="plain"
                      size={32}
                      color={c.muted}
                      onPress={() => remove(idOf(n))}
                    />
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
  city: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: radius.card,
    alignItems: 'flex-start',
  },
  cityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingRight: 40,
    borderRadius: 18,
    minHeight: 64,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismiss: { position: 'absolute', right: 2, top: 2 },
});
