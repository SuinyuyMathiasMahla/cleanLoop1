import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { OutboxCard } from '@/components/OutboxCard';
import { cardPhoto, ReportCard } from '@/components/reports';
import { useReportStore } from '@/store/reportStore';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Banner, Chip, Empty, Segmented, Skeleton } from '@/ui/blocks';
import { Button, IconButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Menu } from '@/ui/Menu';
import { Icon, Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { timeAgo, typeLabel, useT } from '@/i18n';
import {
  AnyReport,
  isCleaned,
  LibraryFilter,
  libraryReports,
  LibrarySort,
  reportIdOf,
} from '@/utils/reports';
import { readSetting, writeSetting } from '@/utils/storage';

type Scope = 'mine' | 'community';
type Layout = 'list' | 'grid';

const FILTERS: LibraryFilter[] = ['all', 'moving', 'cleaned'];
const SORTS: LibrarySort[] = ['updated', 'newest', 'oldest', 'place'];
/** With fewer reports than this, looking is quicker than typing. */
const SEARCH_FROM = 6;
const LAYOUT_KEY = 'cl-reports-layout';

/** Reports as a library: find one by place or code, filter, sort, list or photos. */
export default function ReportsScreen() {
  const router = useRouter();
  const tr = useT();
  const city = useCity();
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
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [sort, setSort] = useState<LibrarySort>('updated');
  const [layout, setLayout] = useState<Layout>('list');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (params.scope === 'community') setScope('community');
  }, [params.scope]);
  useEffect(() => {
    readSetting(LAYOUT_KEY).then((v) => v === 'grid' && setLayout('grid'));
  }, []);

  const load = useCallback(() => {
    if (scope === 'mine') fetchMyReports();
    else fetchPublicReports();
  }, [scope, fetchMyReports, fetchPublicReports]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const source: AnyReport[] = scope === 'mine' ? myReports : publicReports;
  const found = useMemo(
    () => libraryReports(source, { filter, sort, query }),
    [source, filter, sort, query],
  );
  const counts: Record<LibraryFilter, number> = {
    all: source.length,
    moving: source.filter((r) => !isCleaned(r)).length,
    cleaned: source.filter(isCleaned).length,
  };
  const more = !!(scope === 'mine' ? myNextKey : publicNextKey);
  const loadMore = scope === 'mine' ? loadMoreMyReports : loadMorePublicReports;
  const open = (r: AnyReport) => router.navigate(`/(citizen)/report/${reportIdOf(r)}`);
  const pickScope = (s: Scope) => {
    setScope(s);
    setFilter('all');
    setQuery('');
  };
  const flip = () => {
    const next = layout === 'list' ? 'grid' : 'list';
    setLayout(next);
    writeSetting(LAYOUT_KEY, next);
  };

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(citizen)/tabs/profile')} />}
      refreshing={isLoading}
      onRefresh={load}
    >
      <View style={{ gap: space.lg }}>
        <T v="h1" accessibilityRole="header">
          {tr.reports.title}
        </T>
        <OutboxCard kind="citizen" />
        <Segmented
          label={tr.reports.title}
          value={scope}
          onChange={pickScope}
          options={[
            { key: 'mine', label: tr.reports.mine, icon: 'user' },
            { key: 'community', label: city.name, icon: 'city' },
          ]}
        />

        {error ? <Banner icon="offline" text={tr.common.slow} onPress={load} /> : null}

        {isLoading && source.length === 0 ? (
          <View style={{ gap: space.md }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={92} r={24} />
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
              secondary={{
                label: tr.reports.seeCity(city.name),
                onPress: () => pickScope('community'),
              }}
            />
          ) : (
            <Empty
              scene="city"
              title={tr.home.feedEmpty(city.name).all[0]}
              body={tr.home.feedEmpty(city.name).all[1]}
              action={tr.home.report}
              actionIcon="camera"
              onAction={() => router.navigate('/(citizen)/tabs/report')}
            />
          )
        ) : (
          <>
            {source.length >= SEARCH_FROM || more || query ? (
              <Field
                label={tr.reports.search}
                icon="search"
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                returnKeyType="search"
              />
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              accessibilityLabel={tr.reports.filterLabel}
              style={{ marginHorizontal: -space.xl }}
              contentContainerStyle={{ gap: 8, paddingHorizontal: space.xl }}
            >
              {FILTERS.map((f) => (
                <Chip
                  key={f}
                  label={tr.reports.filters[f]}
                  count={counts[f]}
                  on={f === filter}
                  onPress={() => setFilter(f)}
                />
              ))}
            </ScrollView>
            <View style={styles.tools}>
              <Menu
                label={tr.reports.sort}
                value={sort}
                onChange={setSort}
                options={SORTS.map((key) => ({ key, label: tr.reports.sorts[key] }))}
              >
                {(show) => (
                  <Press
                    onPress={show}
                    accessibilityRole="button"
                    accessibilityLabel={`${tr.reports.sort}, ${tr.reports.sorts[sort]}`}
                    style={styles.sort}
                  >
                    <Icon name="sort" size={20} />
                    <T v="label">{tr.reports.sorts[sort]}</T>
                  </Press>
                )}
              </Menu>
              <IconButton
                icon={layout === 'list' ? 'grid' : 'list'}
                label={layout === 'list' ? tr.reports.asGrid : tr.reports.asList}
                variant="plain"
                onPress={flip}
              />
            </View>

            {found.length === 0 ? (
              <Empty
                icon="search"
                title={tr.reports.noMatch}
                body={tr.reports.noMatchBody}
                action={more ? tr.reports.older : tr.reports.clear}
                onAction={
                  more
                    ? loadMore
                    : () => {
                        setQuery('');
                        setFilter('all');
                      }
                }
              />
            ) : layout === 'grid' ? (
              <Grid reports={found} onOpen={open} />
            ) : (
              <View style={{ gap: space.md }}>
                {found.map((r) => (
                  <ReportCard key={reportIdOf(r)} report={r} onPress={() => open(r)} />
                ))}
              </View>
            )}
            {more && found.length ? (
              <Button
                label={tr.common.seeAll}
                variant="tonal"
                onPress={loadMore}
                state={isLoading ? 'loading' : 'idle'}
                style={{ backgroundColor: c.surface }}
                full
              />
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

/** Square photos with their words below, so the photo itself stays clear. */
function Grid({ reports, onOpen }: { reports: AnyReport[]; onOpen: (r: AnyReport) => void }) {
  const tr = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const cols = width >= 700 ? 3 : 2;
  return (
    <View style={styles.grid}>
      {reports.map((r) => {
        const uri = cardPhoto(r);
        const place = r.address || typeLabel(tr, r.type);
        const status = tr.status[(r.status ?? 'pending') as 'pending'];
        return (
          <Press
            key={reportIdOf(r)}
            onPress={() => onOpen(r)}
            accessibilityRole="button"
            accessibilityLabel={`${place}, ${status}`}
            style={{ width: `${100 / cols - 2}%`, borderRadius: radius.card }}
          >
            <View style={[styles.tile, { backgroundColor: c.surface2 }]}>
              {uri ? (
                <Image source={{ uri }} style={StyleSheet.absoluteFill} />
              ) : (
                <Icon name="bin" size={36} color={c.muted} />
              )}
            </View>
            <View style={{ paddingHorizontal: 4, paddingTop: 8, paddingBottom: 6 }}>
              <T v="label" numberOfLines={1}>
                {place}
              </T>
              <T v="caption" muted numberOfLines={1}>
                {status} · {timeAgo(tr, r.completedAt ?? r.updatedAt ?? r.createdAt)}
              </T>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: -space.sm,
  },
  sort: {
    height: 44,
    paddingRight: 14,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'space-between' },
  tile: {
    aspectRatio: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
