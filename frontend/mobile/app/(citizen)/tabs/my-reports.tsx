import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Tiles } from '@/components/home';
import { OutboxCard } from '@/components/OutboxCard';
import { ReportCard } from '@/components/reports';
import { useReportStore } from '@/store/reportStore';
import { Avatar } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { ThemeButton } from '@/ui/Switchers';
import { Banner, Chip, Empty, Segmented, Skeleton } from '@/ui/blocks';
import { Button, IconButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Menu } from '@/ui/Menu';
import { useGrid } from '@/ui/grid';
import { Icon, Press, T } from '@/ui/core';
import { radius, space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { useT } from '@/i18n';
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

/** Room for the title, the search and the switch on one line. */
const ONE_LINE = 900;

/**
 * Reports as a library. The field says whose reports these are and finds one by place or code;
 * one row of tools narrows and orders them; the rest of the page is the reports.
 */
export default function ReportsScreen() {
  const router = useRouter();
  const tr = useT();
  const city = useCity();
  const { gutter, gap, width, columns, beside } = useGrid();
  const params = useLocalSearchParams<{ scope?: string }>();
  const {
    publicReports,
    publicNextKey,
    myReports,
    myNextKey,
    myLoaded,
    publicLoaded,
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
  const [layout, setLayout] = useState<Layout | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (params.scope === 'community') setScope('community');
  }, [params.scope]);
  useEffect(() => {
    readSetting(LAYOUT_KEY).then((v) => {
      if (v === 'grid' || v === 'list') setLayout(v);
    });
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
  const loaded = scope === 'mine' ? myLoaded : publicLoaded;
  const more = !!(scope === 'mine' ? myNextKey : publicNextKey);
  const loadMore = scope === 'mine' ? loadMoreMyReports : loadMorePublicReports;
  const open = (r: AnyReport) => router.navigate(`/(citizen)/report/${reportIdOf(r)}`);
  const pickScope = (s: Scope) => {
    setScope(s);
    setFilter('all');
    setQuery('');
  };
  const searchable = source.length >= SEARCH_FROM || more || !!query;
  const oneLine = width >= ONE_LINE;
  // Rows read best on a phone and photos fill a laptop, until the person chooses
  const shape: Layout = layout ?? (oneLine ? 'grid' : 'list');
  const rows = width >= 1240 ? 3 : beside ? 2 : 1;
  const flip = () => {
    const next = shape === 'list' ? 'grid' : 'list';
    setLayout(next);
    writeSetting(LAYOUT_KEY, next);
  };

  const report = () => router.navigate('/(citizen)/tabs/report');
  const cells = (cols: number) => ({ width: Math.floor((width - gap * (cols - 1)) / cols) });

  const search = searchable ? (
    <View style={oneLine && styles.search}>
      <Field
        label={tr.reports.search}
        icon="search"
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType="search"
      />
    </View>
  ) : null;

  // Beside the filters where they fit, else beside the title, so no filter is cut off
  const tools = source.length ? (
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
            style={[styles.sort, beside && { paddingHorizontal: 14 }]}
          >
            <Icon name="sort" size={22} />
            {beside ? <T v="label">{tr.reports.sorts[sort]}</T> : null}
          </Press>
        )}
      </Menu>
      <IconButton
        icon={shape === 'list' ? 'grid' : 'list'}
        label={shape === 'list' ? tr.reports.asGrid : tr.reports.asList}
        variant="plain"
        onPress={flip}
      />
    </View>
  ) : null;

  let list: React.ReactNode;
  if (source.length === 0 && error) {
    list = (
      <Empty
        icon="offline"
        beside={beside}
        title={tr.home.unreachable}
        body={tr.reports.unreachable}
        action={tr.common.retry}
        onAction={load}
      />
    );
  } else if (!loaded && source.length === 0) {
    list = (
      <View style={[styles.cells, { gap }]}>
        {Array.from({ length: rows * 3 }, (_, i) => (
          <View key={i} style={cells(rows)}>
            <Skeleton height={92} r={24} />
          </View>
        ))}
      </View>
    );
  } else if (source.length === 0) {
    const [title, body] =
      scope === 'mine'
        ? [tr.reports.emptyTitle, tr.reports.emptyBody]
        : tr.home.feedEmpty(city.name).all;
    list = (
      <Empty
        scene={scope === 'mine' ? 'reports' : 'city'}
        beside={beside}
        title={title}
        body={body}
        action={scope === 'mine' ? tr.home.first : tr.home.report}
        actionIcon="camera"
        onAction={report}
        secondary={
          scope === 'mine'
            ? { label: tr.reports.seeCity(city.name), onPress: () => pickScope('community') }
            : undefined
        }
      />
    );
  } else {
    list = (
      <View style={{ gap: space.lg }}>
        <View style={[styles.tools, beside && { gap: gutter }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel={tr.reports.filterLabel}
            style={{ flex: 1, marginHorizontal: -gutter }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}
          >
            {FILTERS.map((f) => (
              <Chip
                key={f}
                label={tr.reports.filters[f]}
                // With older reports still to load, a count would be of this page only
                count={more ? undefined : counts[f]}
                on={f === filter}
                onPress={() => setFilter(f)}
              />
            ))}
          </ScrollView>
          {beside ? tools : null}
        </View>

        {found.length === 0 ? (
          <Empty
            icon="search"
            beside={beside}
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
        ) : shape === 'grid' ? (
          <Tiles reports={found} onOpen={open} columns={Math.max(2, columns)} />
        ) : (
          <View style={[styles.cells, { gap }]}>
            {found.map((r) => (
              <View key={reportIdOf(r)} style={cells(rows)}>
                <ReportCard report={r} onPress={() => open(r)} />
              </View>
            ))}
          </View>
        )}
        {more && found.length ? (
          <Button
            label={tr.home.more}
            variant="tonal"
            onPress={loadMore}
            state={isLoading ? 'loading' : 'idle'}
            style={{ alignSelf: beside ? 'center' : 'stretch' }}
          />
        ) : null}
      </View>
    );
  }

  return (
    <FieldPage
      withNav
      refreshing={isLoading}
      onRefresh={load}
      actions={
        <>
          <ThemeButton />
          <Avatar onPress={() => router.navigate('/(citizen)/tabs/profile')} />
        </>
      }
      field={
        <View style={{ gap: space.lg }}>
          <View style={beside ? styles.headBeside : { gap: space.lg }}>
            <View style={[styles.title, beside && { flex: 1 }]}>
              <T v="h1" accessibilityRole="header" style={{ flex: 1 }}>
                {scope === 'mine' ? tr.reports.title : tr.home.feed(city.name)}
              </T>
              {beside ? null : tools}
            </View>
            {oneLine ? search : null}
            <View style={beside && styles.scope}>
              <Segmented
                label={tr.reports.whose}
                value={scope}
                onChange={pickScope}
                options={[
                  { key: 'mine', label: tr.reports.mine, icon: 'user' },
                  { key: 'community', label: city.name, icon: 'city' },
                ]}
              />
            </View>
          </View>
          {oneLine ? null : search}
        </View>
      }
    >
      <OutboxCard kind="citizen" />
      {error && source.length ? (
        <Banner icon="offline" text={tr.common.slow} onPress={load} />
      ) : null}
      {list}
    </FieldPage>
  );
}

const styles = StyleSheet.create({
  headBeside: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  scope: { width: 280 },
  search: { width: 320 },
  title: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  tools: { flexDirection: 'row', alignItems: 'center' },
  sort: {
    minWidth: 44,
    height: 44,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cells: { flexDirection: 'row', flexWrap: 'wrap' },
});
