import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { OutboxCard } from '@/components/OutboxCard';
import { useReportStore } from '@/store/reportStore';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Banner, BeforeAfter, Card, Empty, Segmented, Skeleton, StepBar } from '@/ui/blocks';
import { Button } from '@/ui/Button';
import { Icon, IconName, Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';
import { AnyReport, afterPhoto, isCleaned, newestFirst, reportIdOf } from '@/utils/reports';

type Scope = 'mine' | 'community';
type View3 = 'group' | 'list' | 'grid';

export default function ReportsScreen() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const params = useLocalSearchParams<{ scope?: string }>();
  const {
    publicReports,
    publicNextKey,
    myReports,
    myNextKey,
    isLoading,
    error,
    fetchPublicReports,
    loadMorePublicReports,
    fetchMyReports,
    loadMoreMyReports,
  } = useReportStore();
  const [scope, setScope] = useState<Scope>(params.scope === 'community' ? 'community' : 'mine');
  const [view, setView] = useState<View3>('group');

  useEffect(() => {
    if (params.scope === 'community') setScope('community');
  }, [params.scope]);

  const load = useCallback(() => {
    if (scope === 'mine') fetchMyReports();
    else fetchPublicReports();
  }, [scope, fetchMyReports, fetchPublicReports]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const source = useMemo(
    () => newestFirst(scope === 'mine' ? myReports : publicReports),
    [scope, myReports, publicReports],
  );
  const moving = source.filter((r) => !isCleaned(r));
  const cleaned = source.filter(isCleaned);
  const open = (r: AnyReport) => router.navigate(`/(citizen)/report/${reportIdOf(r)}`);
  const more = scope === 'mine' ? myNextKey : publicNextKey;

  const views: { key: View3; label: string; icon: IconName }[] = [
    { key: 'group', label: tr.reports.views.group, icon: 'group' },
    { key: 'list', label: tr.reports.views.list, icon: 'list' },
    { key: 'grid', label: tr.reports.views.grid, icon: 'grid' },
  ];

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(citizen)/tabs/profile')} />}
      refreshing={isLoading}
      onRefresh={load}
    >
      <View style={{ gap: space.lg }}>
        <View style={styles.titleRow}>
          <View style={{ flexShrink: 1 }}>
            <T v="h1" accessibilityRole="header">
              {tr.reports.title}
            </T>
            {source.length > 0 ? (
              <T v="small" muted>
                {tr.reports.count(source.length)}
              </T>
            ) : null}
          </View>
          {source.length > 0 ? (
            <View
              style={[styles.views, { backgroundColor: c.surface }]}
              accessibilityRole="radiogroup"
            >
              {views.map((v) => {
                const on = v.key === view;
                return (
                  <Press
                    key={v.key}
                    onPress={() => setView(v.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={v.label}
                    style={[styles.viewBtn, on && { backgroundColor: c.primary }]}
                  >
                    <Icon name={v.icon} size={20} color={on ? c.onPrimary : c.muted} />
                  </Press>
                );
              })}
            </View>
          ) : null}
        </View>
        <OutboxCard kind="citizen" />

        <Segmented
          label={tr.reports.title}
          value={scope}
          onChange={setScope}
          options={[
            { key: 'mine', label: tr.reports.mine, icon: 'user' },
            { key: 'community', label: tr.reports.community, icon: 'city' },
          ]}
        />

        {error ? <Banner icon="offline" text={tr.common.slow} onPress={load} /> : null}

        {isLoading && source.length === 0 ? (
          <View style={{ gap: space.md }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={88} r={24} />
            ))}
          </View>
        ) : source.length === 0 ? (
          scope === 'mine' ? (
            <Empty
              scene="reports"
              title={tr.reports.emptyTitle}
              body={tr.reports.emptyBody}
              action={tr.home.first}
              actionIcon="camera"
              onAction={() => router.navigate('/(citizen)/tabs/report')}
              secondary={{ label: tr.reports.seeCity, onPress: () => setScope('community') }}
            />
          ) : (
            <Empty
              scene="city"
              title={tr.home.feedEmpty.all[0]}
              body={tr.home.feedEmpty.all[1]}
              action={tr.home.report}
              actionIcon="camera"
              onAction={() => router.navigate('/(citizen)/tabs/report')}
            />
          )
        ) : view === 'grid' ? (
          <Grid reports={source} onOpen={open} />
        ) : view === 'list' ? (
          <View style={{ gap: space.md }}>
            {source.map((r) => (
              <ReportRow key={reportIdOf(r)} report={r} onPress={() => open(r)} />
            ))}
          </View>
        ) : (
          <View style={{ gap: space.xl }}>
            {moving.length ? (
              <View style={{ gap: space.md }}>
                <GroupHead label={tr.reports.groups.moving} n={moving.length} />
                {moving.map((r) => (
                  <ReportRow key={reportIdOf(r)} report={r} onPress={() => open(r)} />
                ))}
              </View>
            ) : null}
            {cleaned.length ? (
              <View style={{ gap: space.md }}>
                <GroupHead label={tr.reports.groups.cleaned} n={cleaned.length} />
                <View style={styles.doneGrid}>
                  {cleaned.map((r) => (
                    <Press
                      key={reportIdOf(r)}
                      onPress={() => open(r)}
                      style={styles.doneCell}
                      accessibilityRole="button"
                    >
                      <BeforeAfter
                        before={r.photoUrl as string | undefined}
                        after={afterPhoto(r)}
                        height={110}
                      />
                      <T v="label" numberOfLines={1} style={{ marginTop: 8 }}>
                        {r.address || typeLabel(tr, r.type)}
                      </T>
                      <T v="caption" muted numberOfLines={1}>
                        {timeAgo(tr, (r.completedAt as string) ?? (r.updatedAt as string))}
                      </T>
                    </Press>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        )}

        {more && source.length ? (
          <Button
            label={tr.common.seeAll}
            variant="tonal"
            onPress={scope === 'mine' ? loadMoreMyReports : loadMorePublicReports}
            state={isLoading ? 'loading' : 'idle'}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function GroupHead({ label, n }: { label: string; n: number }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <T v="overline" muted>
        {label}
      </T>
      <View style={[styles.count, { backgroundColor: c.surface2 }]}>
        <T v="caption">{n}</T>
      </View>
    </View>
  );
}

/** A report as one row: photo, place, the latest step in words and the mini tracker. */
function ReportRow({ report, onPress }: { report: AnyReport; onPress: () => void }) {
  const tr = useT();
  const c = useTheme();
  const status = report.status ?? 'pending';
  return (
    <Card
      onPress={onPress}
      style={styles.rrow}
      accessibilityLabel={`${report.address ?? ''}, ${tr.status.sentence[status]}`}
    >
      {report.photoUrl ? (
        <Image source={{ uri: report.photoUrl as string }} style={styles.rimg} />
      ) : (
        <View
          style={[
            styles.rimg,
            { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
          ]}
        >
          <Icon name="bin" size={24} color={c.muted} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title" numberOfLines={1}>
          {report.address || typeLabel(tr, report.type)}
        </T>
        <T v="small" muted numberOfLines={1}>
          {tr.status.sentence[status]} ·{' '}
          {timeAgo(tr, (report.updatedAt as string) ?? (report.createdAt as string))}
        </T>
        <View style={{ marginTop: 8 }}>
          <StepBar status={status} thin />
        </View>
      </View>
    </Card>
  );
}

function Grid({ reports, onOpen }: { reports: AnyReport[]; onOpen: (r: AnyReport) => void }) {
  const tr = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const cols = width >= 700 ? 3 : 2;
  return (
    <View style={styles.grid}>
      {reports.map((r) => {
        const done = isCleaned(r);
        const uri = (done ? afterPhoto(r) : undefined) ?? (r.photoUrl as string | undefined);
        return (
          <Press
            key={reportIdOf(r)}
            onPress={() => onOpen(r)}
            accessibilityRole="button"
            style={[styles.gcell, { width: `${100 / cols - 2}%`, backgroundColor: c.surface2 }]}
          >
            {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} /> : null}
            <View style={styles.gshade} />
            <View style={[styles.gpill, { backgroundColor: done ? brand.sage : brand.white }]}>
              <T v="caption" color={brand.black}>
                {tr.status[(r.status ?? 'pending') as 'pending']}
              </T>
            </View>
            <View style={styles.gtext}>
              <T v="label" color={brand.white} numberOfLines={1}>
                {r.address || typeLabel(tr, r.type)}
              </T>
              <T v="caption" color={brand.white} numberOfLines={1}>
                {timeAgo(tr, (r.updatedAt as string) ?? (r.createdAt as string))}
              </T>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
  },
  views: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, gap: 2 },
  viewBtn: {
    width: 42,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rrow: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 12 },
  rimg: { width: 64, height: 64, borderRadius: radius.md },
  doneGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  doneCell: { width: '47%', flexGrow: 1, borderRadius: radius.card },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'space-between' },
  gcell: { aspectRatio: 0.9, borderRadius: radius.card, overflow: 'hidden' },
  gshade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  gpill: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  gtext: { position: 'absolute', left: 12, right: 12, bottom: 10 },
});
