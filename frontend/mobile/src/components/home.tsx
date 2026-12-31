import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/ui/Button';
import { BeforeAfter, Card, Chip, Empty, SectionHead, StepRing, Tracker } from '@/ui/blocks';
import { Icon, IconName, Press, T } from '@/ui/core';
import { ROOMY, useGrid } from '@/ui/grid';
import { cardPhoto, Thumb } from './reports';
import { CityPicture } from './CityPicture';
import { useCity } from '@/store/cityStore';
import { useTheme } from '@/theme/theme';
import { font, radius, space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';
import {
  AnyReport,
  FeedFilter,
  afterPhoto,
  cleanedThisWeek,
  feedReports,
  isCleaned,
  reportIdOf,
  statusSentence,
  wardOf,
} from '@/utils/reports';

const FIELD_PHOTO = 1.5;

/** The field for someone with nothing sent yet: their city, the question and the way to answer. */
export function AskField({
  title,
  sub,
  onReport,
  secondary,
}: {
  title: string;
  sub: string;
  onReport: () => void;
  secondary?: { label: string; onPress: () => void };
}) {
  const tr = useT();
  const { width: screen, height: tall } = useWindowDimensions();
  const { width, beside } = useGrid();
  const city = useCity();
  const picture = beside ? Math.min(460, Math.round(width * 0.4)) : width;
  // A low phone keeps its height for the words and what comes below them
  const pictured = beside || tall >= LOW;
  return (
    <View style={beside ? styles.askBeside : { gap: space.xl }}>
      {pictured ? (
        <View
          style={[
            styles.askPicture,
            { width: picture },
            { height: beside ? picture / FIELD_PHOTO : Math.min(168, Math.round(tall * 0.19)) },
          ]}
        >
          <CityPicture city={city} />
        </View>
      ) : null}
      <View style={[{ gap: space.xl }, beside && { flex: 1 }]}>
        <View style={{ gap: space.md, alignItems: 'flex-start' }}>
          <CityPill />
          <T v={screen < ROOMY ? 'h1' : 'display'} accessibilityRole="header">
            {title}
          </T>
          <T v="body" muted>
            {sub}
          </T>
        </View>
        <View style={styles.askActions}>
          <Button
            label={tr.home.report}
            icon="camera"
            variant="light"
            onPress={onReport}
            style={beside ? undefined : styles.askAction}
          />
          {secondary ? (
            <Button
              label={secondary.label}
              variant="glass"
              onPress={secondary.onPress}
              style={beside ? undefined : styles.askAction}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const LOW = 740;

/** Which city this is, and the way to another. */
function CityPill() {
  const tr = useT();
  const c = useTheme();
  const router = useRouter();
  const city = useCity();
  return (
    <Press
      onPress={() => router.navigate('/city')}
      style={[styles.pill, { backgroundColor: c.surface }]}
      accessibilityRole="button"
      accessibilityLabel={`${city.name}, ${tr.city.change}`}
    >
      <Icon name="pin" size={18} color={c.ink} />
      <T v="label" numberOfLines={1}>
        {city.name}
      </T>
      <Icon name="chevronDown" size={18} color={c.ink} />
    </Press>
  );
}

/**
 * The field for someone who has reported: what is happening to it, said once and large, with
 * its photo and its four steps. With several, a row of photos picks which one.
 */
export function FollowField({
  title,
  reports,
  onOpen,
  onSeeAll,
}: {
  title: string;
  reports: AnyReport[];
  onOpen: (r: AnyReport) => void;
  onSeeAll: () => void;
}) {
  const tr = useT();
  const c = useTheme();
  const { width, beside } = useGrid();
  const [chosenId, setChosenId] = useState<string>();
  const chosen = reports.find((r) => reportIdOf(r) === chosenId) ?? reports[0];
  if (!chosen) return null;
  const status = chosen.status ?? 'pending';
  const place = chosen.address || typeLabel(tr, chosen.type);
  const sentence = statusSentence(tr, status, chosen.crewName);
  const photo = cardPhoto(chosen);
  const photoWidth = beside ? Math.min(400, Math.round(width * 0.36)) : 104;
  const picks =
    reports.length > 1 ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={beside ? styles.picksBeside : styles.picks}
        contentContainerStyle={{ gap: 4, paddingHorizontal: beside ? 0 : space.lg }}
      >
        {reports.map((r) => {
          const step = r.status ?? 'pending';
          return (
            <Press
              key={reportIdOf(r)}
              onPress={() => setChosenId(reportIdOf(r))}
              accessibilityRole="button"
              accessibilityState={{ selected: r === chosen }}
              accessibilityLabel={tr.home.show(
                r.address || typeLabel(tr, r.type),
                statusSentence(tr, step, r.crewName),
              )}
              style={[styles.pick, r === chosen && { backgroundColor: c.surface2 }]}
            >
              <StepRing status={step} size={60}>
                <Thumb uri={cardPhoto(r)} size={46} round />
              </StepRing>
            </Press>
          );
        })}
      </ScrollView>
    ) : null;
  return (
    <View style={{ gap: beside ? space.xl : space.md }}>
      <View style={styles.followHead}>
        <T v="title" muted accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </T>
        {beside ? picks : null}
        <Press onPress={onSeeAll} accessibilityRole="link" style={styles.link}>
          <T v="label" style={{ textDecorationLine: 'underline' }}>
            {tr.common.seeAll}
          </T>
        </Press>
      </View>
      {beside ? null : picks}
      <Press
        onPress={() => onOpen(chosen)}
        accessibilityRole="button"
        accessibilityLabel={`${place}, ${sentence}`}
        style={[styles.follow, { gap: beside ? 40 : space.lg }]}
      >
        <View style={styles.followRow}>
          <View style={{ flex: 1, gap: space.sm }}>
            <T v={beside ? 'display' : 'h1'}>{sentence}</T>
            <T v="body" muted numberOfLines={3}>
              {place} · {timeAgo(tr, chosen.updatedAt ?? chosen.createdAt)}
            </T>
            {beside ? (
              <View style={styles.track}>
                <Tracker status={status} />
              </View>
            ) : null}
          </View>
          {photo ? (
            <Image
              source={{ uri: photo }}
              accessible={false}
              style={{
                width: photoWidth,
                height: beside ? photoWidth / FIELD_PHOTO : photoWidth,
                borderRadius: beside ? radius.card : radius.md,
                backgroundColor: c.surface2,
              }}
            />
          ) : null}
        </View>
        {beside ? null : <Tracker status={status} />}
      </Press>
    </View>
  );
}

/** The field when there is something to say and nothing to follow. */
export function SayField({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  const { beside } = useGrid();
  return (
    <View style={{ gap: space.xl, paddingTop: space.lg, alignItems: 'flex-start' }}>
      <View style={{ gap: space.md }}>
        <T v={beside ? 'display' : 'h1'} accessibilityRole="header">
          {title}
        </T>
        <T v="body" muted style={{ maxWidth: 420 }}>
          {body}
        </T>
      </View>
      {action ? <Button label={action} variant="light" onPress={onAction} /> : null}
    </View>
  );
}

/** Posts shown at first and added by each tap: three on a phone, else two rows. */
const postsFor = (columns: number) => (columns === 1 ? 3 : columns * 2);

/** What is reported and cleaned around the city, as photos with their place and status. */
export function NeighbourFeed({
  reports,
  followed,
  ward,
  onOpen,
}: {
  reports: AnyReport[];
  followed: AnyReport[];
  ward?: string;
  onOpen: (r: AnyReport) => void;
}) {
  const tr = useT();
  const router = useRouter();
  const { gutter, columns, beside } = useGrid();
  const step = postsFor(columns);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [more, setMore] = useState(0);
  const shown = step * (more + 1);
  const posts = useMemo(
    () => feedReports(reports, filter, { ward, followed }),
    [reports, filter, ward, followed],
  );
  const week = ward ? cleanedThisWeek(reports, ward).length : 0;
  const filters = (['all', 'near', 'moving', 'cleaned'] as const).filter(
    (f) => f !== 'near' || ward,
  );
  const pick = (f: FeedFilter) => {
    setFilter(f);
    setMore(0);
  };
  const city = useCity();
  const [emptyTitle, emptyBody] = tr.home.feedEmpty(city.name)[filter];
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: 4 }}>
        <SectionHead
          title={tr.home.feed(city.name)}
          action={tr.city.change}
          onAction={() => router.navigate('/city')}
        />
        {ward && week > 0 ? (
          <T v="small" muted>
            {tr.home.feedCount(week, ward)}
          </T>
        ) : null}
      </View>
      {reports.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={tr.home.filterLabel}
          style={{ marginHorizontal: -gutter, flexGrow: 0 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}
        >
          {filters.map((f) => (
            <Chip key={f} label={tr.home.filters[f]} on={f === filter} onPress={() => pick(f)} />
          ))}
        </ScrollView>
      ) : null}
      {posts.length === 0 ? (
        <Empty
          scene={reports.length ? undefined : 'city'}
          beside={beside}
          icon="filter"
          title={emptyTitle}
          body={emptyBody}
          action={filter === 'all' ? undefined : tr.home.showAll}
          onAction={() => pick('all')}
        />
      ) : (
        <Tiles reports={posts.slice(0, shown)} onOpen={onOpen} />
      )}
      {posts.length > shown ? (
        <Button
          label={tr.home.more}
          variant="tonal"
          onPress={() => setMore((n) => n + 1)}
          style={{ alignSelf: beside ? 'center' : 'stretch' }}
        />
      ) : null}
    </View>
  );
}

/** Reports on the page's columns, or on as many as asked for. */
export function Tiles({
  reports,
  onOpen,
  columns,
  children,
}: {
  reports: AnyReport[];
  columns?: number;
  onOpen?: (r: AnyReport) => void;
  /** Takes the room a short row leaves. */
  children?: React.ReactNode;
}) {
  const { width, column: usual, gap } = useGrid();
  const column = columns ? Math.floor((width - gap * (columns - 1)) / columns) : usual;
  return (
    <View style={[styles.tiles, { gap }]}>
      {reports.map((r) => (
        <Tile key={reportIdOf(r)} report={r} width={column} onOpen={onOpen} />
      ))}
      {children ? <View style={{ flex: 1 }}>{children}</View> : null}
    </View>
  );
}

/** A report as its photo, with the place, its status and when under it. */
function Tile({
  report,
  width,
  onOpen,
}: {
  report: AnyReport;
  width: number;
  onOpen?: (r: AnyReport) => void;
}) {
  const tr = useT();
  const c = useTheme();
  const height = Math.round((width - TILE_PAD * 2) * 0.62);
  const status = report.status ?? 'pending';
  const place = report.address || typeLabel(tr, report.type);
  const ward = wardOf(report);
  const when = timeAgo(tr, report.completedAt ?? report.updatedAt ?? report.createdAt);
  const label = tr.status[status as 'pending'];
  const look = [styles.tile, { width, backgroundColor: c.surface }];
  const inside = (
    <>
      {report.photoUrl || afterPhoto(report) ? (
        isCleaned(report) ? (
          <BeforeAfter
            before={report.photoUrl}
            after={afterPhoto(report)}
            height={height}
            style={{ borderRadius: radius.md }}
          />
        ) : (
          <Image
            source={{ uri: report.photoUrl }}
            style={{ height, borderRadius: radius.md, backgroundColor: c.surface2 }}
            accessibilityLabel={typeLabel(tr, report.type)}
          />
        )
      ) : (
        <View style={[styles.center, styles.noPhoto, { height, backgroundColor: c.surface2 }]}>
          <Icon name={report.type === 'dumping' ? 'dump' : 'bin'} size={40} color={c.muted} />
        </View>
      )}
      <View style={styles.tileWords}>
        <T v="title" numberOfLines={2}>
          {place}
        </T>
        <View style={styles.tileStatus}>
          <Icon name={STATUS_ICON[status] ?? 'send'} size={18} color={c.ink} />
          <T v="small" muted numberOfLines={1} style={{ flex: 1 }}>
            <T v="small" style={{ fontFamily: font.semibold }}>
              {label}
            </T>
            {` · ${when}`}
            {ward && !place.includes(ward) ? ` · ${ward}` : ''}
          </T>
        </View>
      </View>
    </>
  );
  if (!onOpen) return <View style={look}>{inside}</View>;
  return (
    <Press
      onPress={() => onOpen(report)}
      accessibilityRole="button"
      accessibilityLabel={`${place}, ${tr.status.sentence[status]}, ${when}`}
      style={look}
    >
      {inside}
    </Press>
  );
}

const TILE_PAD = 8;

const STATUS_ICON: Record<string, IconName> = {
  pending: 'send',
  assigned: 'crew',
  in_progress: 'pin',
  resolved: 'checkCircle',
};

/**
 * "How a report travels": the four steps on the same ring the citizen's own photos get, so
 * it is already familiar when the first report goes out. Tap a step to read what happens; on a
 * `page` with the width for it, all four stand side by side.
 */
export function HowCard({ page }: { page?: boolean }) {
  const tr = useT();
  const c = useTheme();
  const { beside } = useGrid();
  const [at, setAt] = useState(0);
  const step = STEPS[at];
  if (page && beside) {
    return (
      <View style={{ gap: space.lg }}>
        <SectionHead title={tr.home.how} />
        <View style={{ flexDirection: 'row', gap: space.xxl }}>
          {STEPS.map((s, i) => (
            <View key={s} style={{ flex: 1, gap: space.md }}>
              <View style={[styles.howBadge, styles.center, { backgroundColor: c.primary }]}>
                <Icon name={HOW_ICON[s]} size={26} color={c.onPrimary} />
              </View>
              <View style={{ gap: 4 }}>
                <T v="title">{tr.status.steps[i]}</T>
                <T v="small" muted>
                  {tr.home.howSteps[i]}
                </T>
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  }
  return (
    <Card>
      <T v="h2" accessibilityRole="header">
        {tr.home.how}
      </T>
      <View style={styles.howNow} accessibilityLiveRegion="polite">
        <StepRing status={step} size={88}>
          <View style={[styles.howIcon, styles.center, { backgroundColor: c.primary }]}>
            <Icon name={HOW_ICON[step]} size={32} color={c.onPrimary} />
          </View>
        </StepRing>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="title">{tr.status.steps[at]}</T>
          <T v="small" muted style={{ minHeight: 57 }}>
            {tr.home.howSteps[at]}
          </T>
        </View>
      </View>
      <View style={styles.howRow}>
        {STEPS.map((s, i) => (
          <Press
            key={s}
            onPress={() => setAt(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === at }}
            accessibilityLabel={`${tr.status.step(i + 1)}, ${tr.status.steps[i]}`}
            style={styles.howStep}
          >
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor:
                  i === at || at === STEPS.length - 1 ? c.barNow : i < at ? c.barDone : c.barOff,
              }}
            />
            <T
              v="caption"
              color={i === at ? c.ink : c.muted}
              style={{ fontFamily: font.semibold }}
              numberOfLines={1}
            >
              {tr.status.steps[i]}
            </T>
          </Press>
        ))}
      </View>
    </Card>
  );
}

const STEPS = ['pending', 'assigned', 'in_progress', 'resolved'] as const;
const HOW_ICON: Record<(typeof STEPS)[number], IconName> = {
  pending: 'camera',
  assigned: 'crew',
  in_progress: 'broom',
  resolved: 'check',
};

/** Cleaned reports nearby: one sideways row on phones, a row of the page's columns above that. */
export function CleanedFeed({
  reports,
  emptyTitle,
  emptyBody,
  children,
}: {
  reports: AnyReport[];
  /** Fills the row when there are fewer cleanups than columns; left out otherwise. */
  children?: React.ReactNode;
  emptyTitle: string;
  emptyBody: string;
}) {
  const tr = useT();
  const { width, columns, gutter, beside } = useGrid();
  return (
    <View style={{ gap: space.lg }}>
      <SectionHead title={tr.home.near} />
      {reports.length === 0 ? (
        <Empty scene="city" beside={beside} title={emptyTitle} body={emptyBody} />
      ) : columns > 1 ? (
        <Tiles reports={reports.slice(0, columns)}>
          {reports.length < columns ? children : null}
        </Tiles>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={{ gap: space.md, paddingHorizontal: gutter }}
        >
          {reports.slice(0, 8).map((r) => (
            <Tile
              key={reportIdOf(r)}
              report={r}
              width={reports.length > 1 ? Math.round(width * 0.84) : width}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** What an account adds, asked once the page has shown what reporting does. */
export function JoinCard({ onJoin, tile }: { onJoin: () => void; tile?: boolean }) {
  const tr = useT();
  const { beside: roomy } = useGrid();
  const beside = roomy && !tile;
  return (
    <Card style={tile ? styles.joinTile : beside ? styles.joinBeside : { gap: space.lg }}>
      <View style={[{ gap: 6 }, beside && { flex: 1 }]}>
        <T v="h2" accessibilityRole="header">
          {tr.home.joinTitle}
        </T>
        <T v="body" muted>
          {tr.home.joinBody}
        </T>
      </View>
      <Button
        label={tr.common.signUp}
        onPress={onJoin}
        full={!roomy}
        style={tile && { alignSelf: 'flex-start' }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  askBeside: { flexDirection: 'row-reverse', alignItems: 'center', gap: 40 },
  askPicture: { borderRadius: radius.card, overflow: 'hidden' },
  askActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  askAction: { flexGrow: 1, paddingHorizontal: space.lg },
  pill: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  followHead: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  link: { minHeight: 44, justifyContent: 'center' },
  picks: { marginHorizontal: -space.xl, flexGrow: 0 },
  picksBeside: { flexGrow: 0, flexShrink: 1 },
  pick: { padding: 6, borderRadius: radius.card },
  follow: { borderRadius: radius.card },
  followRow: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  track: { maxWidth: 480, marginTop: space.lg },
  center: { alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { padding: TILE_PAD, borderRadius: radius.card, alignSelf: 'stretch' },
  noPhoto: { borderRadius: radius.md },
  tileWords: { gap: 4, paddingHorizontal: space.sm, paddingTop: space.md, paddingBottom: space.sm },
  tileStatus: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  joinTile: { flex: 1, justifyContent: 'space-between', gap: space.lg, padding: space.xxl },
  joinBeside: { flexDirection: 'row', alignItems: 'center', gap: 40, padding: space.xxl },
  howBadge: { width: 52, height: 52, borderRadius: 26 },
  howNow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14 },
  howIcon: { width: 68, height: 68, borderRadius: 34 },
  howRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  howStep: { flex: 1, minHeight: 48, justifyContent: 'center', gap: 8, borderRadius: 12 },
});
