import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useReportStore } from '@/store/reportStore';
import { useTaskStore } from '@/store/taskStore';
import { Avatar } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { ThemeButton } from '@/ui/Switchers';
import { Cells } from '@/ui/Columns';
import { useGrid } from '@/ui/grid';
import { Banner, Card, Chip, Empty, SectionHead, Skeleton } from '@/ui/blocks';
import { Icon, T } from '@/ui/core';
import { ReportCard } from '@/components/reports';
import { SayField } from '@/components/home';
import { NextTaskField, WorkDone } from '@/components/TaskCard';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { useT } from '@/i18n';
import { SitesMap } from '@/ui/TileMap';
import { isOpen, sortBySchedule, taskIdOf } from '@/utils/tasks';
import { AnyReport, reportIdOf } from '@/utils/reports';

const STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'] as const;
type St = (typeof STATUSES)[number];

export default function CrewHome() {
  const router = useRouter();
  const tr = useT();
  const city = useCity();
  const c = useTheme();
  const { gutter, beside, wide } = useGrid();
  const { allReports, fetchAllReports } = useReportStore();
  const { tasks: mine, isLoading: loading, loaded, error, fetchTasks } = useTaskStore();
  const [tab, setTab] = useState<St>('pending');
  const load = useCallback(() => {
    fetchTasks();
    fetchAllReports();
  }, [fetchTasks, fetchAllReports]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const open = useMemo(() => sortBySchedule(mine.filter(isOpen)), [mine]);
  const next = open[0];
  const now = new Date();
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const week = mine.filter((t) => new Date(t.scheduledAt) >= weekStart && t.status !== 'cancelled');

  const assigned = useMemo(() => new Set(open.flatMap((t) => t.reportIds ?? [])), [open]);
  const sites = useMemo(
    () =>
      (allReports as AnyReport[]).filter(
        (r) =>
          assigned.has(reportIdOf(r)) &&
          r.status !== 'resolved' &&
          r.lat != null &&
          r.lng != null &&
          Number.isFinite(Number(r.lat)) &&
          Number.isFinite(Number(r.lng)),
      ),
    [allReports, assigned],
  );
  const counts = Object.fromEntries(
    STATUSES.map((s) => [s, (allReports as AnyReport[]).filter((r) => r.status === s).length]),
  ) as Record<St, number>;
  const list = (allReports as AnyReport[]).filter((r) => r.status === tab).slice(0, 20);

  let field: React.ReactNode;
  if (!loaded && loading) {
    field = <Skeleton height={220} r={24} />;
  } else if (next) {
    field = (
      <NextTaskField
        title={tr.crew.waiting(open.length)}
        more={open.length > 1 ? tr.common.seeAll : undefined}
        onMore={() => router.navigate('/(crew)/tabs/tasks')}
        task={next}
        photo={
          (allReports as AnyReport[]).find((r) => next.reportIds?.includes(reportIdOf(r)))?.photoUrl
        }
        onPress={() => router.navigate(`/(crew)/task/${taskIdOf(next)}`)}
      />
    );
  } else if (error) {
    field = (
      <SayField title={tr.crew.loadFailed} body={error} action={tr.common.retry} onAction={load} />
    );
  } else {
    field = (
      <SayField
        title={mine.length ? tr.crew.caughtUp : tr.crew.freshTitle}
        body={mine.length ? tr.crew.caughtUpSub : tr.crew.freshSub}
      />
    );
  }

  return (
    <FieldPage
      withNav
      actions={
        <>
          <ThemeButton />
          <Avatar onPress={() => router.navigate('/(crew)/tabs/profile')} />
        </>
      }
      refreshing={loading}
      onRefresh={load}
      field={field}
    >
      {error && next ? <Banner icon="offline" text={error} onPress={load} /> : null}

      <View style={wide ? styles.columns : { gap: 40 }}>
        <View style={[{ gap: space.md }, wide && { flex: 1 }]}>
          <SectionHead title={tr.crew.map} />
          <View>
            <SitesMap
              height={wide ? 320 : 220}
              sites={sites.map((r) => ({
                id: reportIdOf(r),
                latitude: Number(r.lat),
                longitude: Number(r.lng),
                label: r.address ?? tr.crew.map,
                active: r.status === 'in_progress',
              }))}
              onPress={(id) => {
                const task = open.find((t) => t.reportIds?.includes(id));
                if (task) router.navigate(`/(crew)/task/${taskIdOf(task)}`);
              }}
            />
            <View style={[styles.mapTag, { backgroundColor: c.bg }]}>
              <Icon name="pin" size={16} />
              <T v="caption">{sites.length ? tr.crew.mapCount(sites.length) : tr.crew.mapEmpty}</T>
            </View>
          </View>
        </View>
        {week.length > 0 ? (
          <View style={[{ gap: space.md }, wide && styles.aside]}>
            <SectionHead
              title={tr.crew.week}
              action={tr.crew.recordTitle}
              onAction={() => router.navigate('/(crew)/tabs/report')}
            />
            <Card>
              <WorkDone done={week.filter((t) => !isOpen(t)).length} all={week.length} />
            </Card>
          </View>
        ) : null}
      </View>

      <View style={{ gap: space.lg }}>
        <SectionHead title={tr.crew.cityReports(city.name)} />
        {allReports.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter, flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}
          >
            {STATUSES.map((s) => (
              <Chip
                key={s}
                label={tr.status[s]}
                on={tab === s}
                count={counts[s]}
                onPress={() => setTab(s)}
              />
            ))}
          </ScrollView>
        ) : null}
        {list.length === 0 ? (
          <Empty
            icon="document"
            beside={beside}
            title={allReports.length ? tr.crew.noReports : tr.reports.emptyTitle}
            body={allReports.length ? tr.crew.noReportsBody : tr.crew.noReportsCity(city.name)}
          />
        ) : (
          <Cells>
            {list.map((r) => (
              <ReportCard key={reportIdOf(r)} report={r} />
            ))}
          </Cells>
        )}
      </View>
    </FieldPage>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: 40 },
  aside: { width: 380 },
  mapTag: {
    position: 'absolute',
    left: 12,
    top: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.pill,
  },
});
