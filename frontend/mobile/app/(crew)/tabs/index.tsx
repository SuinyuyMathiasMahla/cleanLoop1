import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { tasksApi, Task, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useReportStore } from '@/store/reportStore';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Button } from '@/ui/Button';
import { Banner, Card, Chip, SectionHead, Skeleton, StepBar } from '@/ui/blocks';
import { Icon, T } from '@/ui/core';
import { TaskCard } from '@/components/TaskCard';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';
import { isMine, isOpen, onTimeRate, sortBySchedule, taskIdOf } from '@/utils/tasks';
import { AnyReport, reportIdOf } from '@/utils/reports';

// react-native-maps has no web build, so it is only loaded on phones.
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
let MapView: any = null;
let Marker: any = null;
let UrlTile: any = null;
if (Platform.OS !== 'web') {
  const maps = require('react-native-maps');
  MapView = maps.default;
  Marker = maps.Marker;
  UrlTile = maps.UrlTile;
}
/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

const STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'] as const;
type St = (typeof STATUSES)[number];

export default function CrewHome() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const user = useAuthStore((s) => s.user);
  const { allReports, fetchAllReports } = useReportStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<St>('pending');
  const mapRef = useRef<{
    fitToCoordinates: (c: unknown[], o: unknown) => void;
    animateToRegion: (r: unknown, ms: number) => void;
  } | null>(null);
  const userId = user?.userId ?? '';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await tasksApi.getAll();
      setTasks(data.tasks ?? []);
      await fetchAllReports();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [fetchAllReports]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const mine = useMemo(() => tasks.filter((t) => isMine(t, userId)), [tasks, userId]);
  const open = useMemo(() => sortBySchedule(mine.filter(isOpen)), [mine]);
  const next = open[0];
  const now = new Date();
  const today = mine.filter(
    (t) => new Date(t.scheduledAt).toDateString() === now.toDateString(),
  ).length;
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const week = mine.filter((t) => new Date(t.scheduledAt) >= weekStart).length;
  const rate = onTimeRate(mine);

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
  const sitesKey = sites.map((r) => `${reportIdOf(r)}:${r.lat},${r.lng}`).join('|');
  useEffect(() => {
    if (!mapRef.current || sites.length === 0) return;
    if (sites.length > 1) {
      mapRef.current.fitToCoordinates(
        sites.map((r) => ({ latitude: Number(r.lat), longitude: Number(r.lng) })),
        { edgePadding: { top: 48, right: 48, bottom: 48, left: 48 }, animated: true },
      );
    } else {
      mapRef.current.animateToRegion(
        {
          latitude: Number(sites[0].lat),
          longitude: Number(sites[0].lng),
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        },
        350,
      );
    }
    // The key captures every change to the site list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sitesKey]);

  const counts = Object.fromEntries(
    STATUSES.map((s) => [s, (allReports as AnyReport[]).filter((r) => r.status === s).length]),
  ) as Record<St, number>;
  const list = (allReports as AnyReport[]).filter((r) => r.status === tab).slice(0, 20);
  const first = sites[0];

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(crew)/tabs/profile')} />}
      refreshing={loading}
      onRefresh={load}
    >
      {!loaded && loading ? (
        <View style={{ gap: space.lg }}>
          <Skeleton height={70} width="80%" />
          <Skeleton height={110} r={24} />
          <Skeleton height={190} r={24} />
        </View>
      ) : (
        <View style={{ gap: space.xl }}>
          <View style={{ gap: 6 }}>
            <T v="h1" style={{ fontSize: 36, lineHeight: 38 }} accessibilityRole="header">
              {open.length
                ? tr.crew.waiting(open.length)
                : mine.length
                  ? tr.crew.caughtUp
                  : tr.crew.freshTitle}
            </T>
            <T v="body" muted>
              {open.length
                ? tr.crew.waitingSub
                : mine.length
                  ? tr.crew.caughtUpSub
                  : tr.crew.freshSub}
            </T>
          </View>

          {error ? <Banner icon="offline" text={error} onPress={load} /> : null}

          {/* No row of zeros before the first task. */}
          {mine.length > 0 ? (
            <Card style={styles.stats}>
              {[
                [today, tr.crew.today],
                [week, tr.crew.week],
                [rate === null ? '–' : `${rate}%`, tr.crew.onTime],
              ].map(([v, l], i) => (
                <View
                  key={i}
                  style={[styles.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: c.line }]}
                  accessible
                  accessibilityLabel={`${v} ${l}`}
                >
                  <T v="h1">{v}</T>
                  <T v="caption" muted>
                    {l}
                  </T>
                </View>
              ))}
            </Card>
          ) : null}

          {next ? (
            <View style={{ gap: space.md }}>
              <SectionHead
                title={next.status === 'in_progress' ? tr.crew.inProgress : tr.crew.upNext}
                action={open.length > 1 ? tr.crew.more(open.length - 1) : undefined}
                onAction={() => router.navigate('/(crew)/tabs/tasks')}
              />
              <TaskCard
                task={next}
                onPress={() => router.navigate(`/(crew)/task/${taskIdOf(next)}`)}
              />
              <Button
                label={next.status === 'in_progress' ? tr.crew.continue : tr.crew.open}
                icon="arrowRight"
                onPress={() => router.navigate(`/(crew)/task/${taskIdOf(next)}`)}
                full
              />
            </View>
          ) : null}

          <View style={{ gap: space.md }}>
            <SectionHead title={tr.crew.map} />
            <View style={[styles.map, { backgroundColor: c.surface }]}>
              {MapView ? (
                <MapView
                  ref={mapRef}
                  style={StyleSheet.absoluteFill}
                  mapType="none"
                  rotateEnabled={false}
                  pitchEnabled={false}
                  initialRegion={{
                    latitude: first ? Number(first.lat) : 4.155,
                    longitude: first ? Number(first.lng) : 9.241,
                    latitudeDelta: sites.length > 1 ? 0.06 : 0.015,
                    longitudeDelta: sites.length > 1 ? 0.06 : 0.015,
                  }}
                >
                  {UrlTile ? (
                    <UrlTile
                      urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                      maximumZ={19}
                      tileSize={256}
                    />
                  ) : null}
                  {sites.map((r) => (
                    <Marker
                      key={reportIdOf(r)}
                      coordinate={{ latitude: Number(r.lat), longitude: Number(r.lng) }}
                      title={r.address ?? ''}
                      description={r.description ?? ''}
                      pinColor={r.status === 'in_progress' ? brand.sage : brand.forest}
                    />
                  ))}
                </MapView>
              ) : (
                <View style={styles.mapWeb}>
                  <Icon name="map" size={32} color={c.muted} />
                  <T v="small" muted center>
                    {tr.crew.mapWeb}
                  </T>
                </View>
              )}
              <View style={[styles.mapTag, { backgroundColor: c.bg }]}>
                <Icon name="pin" size={16} />
                <T v="caption">
                  {sites.length ? tr.crew.mapCount(sites.length) : tr.crew.mapEmpty}
                </T>
              </View>
            </View>
          </View>

          <View style={{ gap: space.md }}>
            <SectionHead title={tr.crew.cityReports} />
            {allReports.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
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
              <T v="small" muted>
                {allReports.length ? tr.crew.noReports : tr.crew.noReportsCity}
              </T>
            ) : (
              list.map((r) => (
                <Card key={reportIdOf(r)} style={styles.rep}>
                  {r.photoUrl ? (
                    <Image source={{ uri: r.photoUrl }} style={styles.repImg} />
                  ) : (
                    <View style={[styles.repImg, { backgroundColor: c.surface2 }]} />
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="label" numberOfLines={1}>
                      {r.address || typeLabel(tr, r.type)}
                    </T>
                    <T v="caption" muted numberOfLines={1}>
                      {typeLabel(tr, r.type)} · {timeAgo(tr, r.createdAt)}
                    </T>
                    <View style={{ marginTop: 6 }}>
                      <StepBar status={r.status} thin />
                    </View>
                  </View>
                </Card>
              ))
            )}
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 0 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  map: { height: 220, borderRadius: radius.card, overflow: 'hidden' },
  mapWeb: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  mapTag: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.pill,
  },
  rep: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 },
  repImg: { width: 56, height: 56, borderRadius: radius.md },
});
