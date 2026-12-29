import React, { useMemo, useState } from 'react';
import {
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, IconButton } from '@/ui/Button';
import { ReportSocial } from '@/components/ReportSocial';
import { BeforeAfter, Card, Chip, Empty, SectionHead, StepRing, Tracker } from '@/ui/blocks';
import { Icon, IconName, Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, font, maxContentWidth, radius, space } from '@/theme/tokens';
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

// Metro bundles images through require; there is no typed import for them here.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FAKO = require('../../assets/images/fako.jpg');

/** The Mount Cameroon card with the one action that matters: report waste. */
export function HeroCard({
  place,
  title,
  sub,
  action,
  onAction,
  secondary,
}: {
  place: string;
  title: string;
  sub: string;
  action: string;
  onAction: () => void;
  secondary?: { label: string; onPress: () => void };
}) {
  return (
    <ImageBackground
      source={FAKO}
      resizeMode="cover"
      style={styles.hero}
      imageStyle={{ borderRadius: radius.hero, width: '100%', height: '100%' }}
      accessibilityLabel="Mount Cameroon seen from Buea"
    >
      <View style={styles.heroShade} />
      <View style={styles.chip}>
        <Icon name="pin" size={18} color={brand.black} />
        <T v="label" color={brand.black} numberOfLines={1}>
          {place}
        </T>
      </View>
      <View style={styles.heroBody}>
        <T v="display" color={brand.white} accessibilityRole="header">
          {title}
        </T>
        <T
          v="body"
          color={brand.white}
          style={{ marginTop: 8, marginBottom: 18, opacity: 0.92, fontSize: 17 }}
        >
          {sub}
        </T>
        <View style={styles.heroActions}>
          <Button
            label={action}
            icon="camera"
            variant="light"
            onPress={onAction}
            style={{ flex: 1 }}
          />
          {secondary ? (
            <IconButton
              icon="search"
              label={secondary.label}
              variant="glass"
              size={52}
              onPress={secondary.onPress}
            />
          ) : null}
        </View>
      </View>
    </ImageBackground>
  );
}

/** The way in to reporting for people who already know the app: one strip, one tap. */
export function ReportStrip({ onPress }: { onPress: () => void }) {
  const tr = useT();
  return (
    <Press
      onPress={onPress}
      strength="medium"
      accessibilityRole="button"
      accessibilityLabel={tr.home.report}
      style={styles.strip}
    >
      <Image source={FAKO} style={styles.stripPhoto} resizeMode="cover" />
      <View style={[styles.stripPhoto, { backgroundColor: 'rgba(12,24,16,0.5)' }]} />
      <T v="h2" color={brand.white} style={{ flex: 1 }}>
        {tr.home.hero}
      </T>
      <View style={styles.stripKey}>
        <Icon name="camera" size={22} color={brand.black} />
        <T v="label" color={brand.black}>
          {tr.home.report}
        </T>
      </View>
    </Press>
  );
}

/**
 * The citizen's own reports: a row of photos ringed by their four steps, and the chosen
 * one opened below. With a single report there is nothing to choose, so the row is left out.
 */
export function FollowedReports({
  reports,
  onOpen,
}: {
  reports: AnyReport[];
  onOpen: (r: AnyReport) => void;
}) {
  const tr = useT();
  const c = useTheme();
  const [chosenId, setChosenId] = useState<string>();
  const chosen = reports.find((r) => reportIdOf(r) === chosenId) ?? reports[0];
  if (!chosen) return null;
  return (
    <View style={{ gap: space.md }}>
      {reports.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -space.xl }}
          contentContainerStyle={{ gap: 4, paddingHorizontal: space.lg }}
        >
          {reports.map((r) => {
            const on = r === chosen;
            const status = r.status ?? 'pending';
            const place = r.address || typeLabel(tr, r.type);
            return (
              <Press
                key={reportIdOf(r)}
                onPress={() => setChosenId(reportIdOf(r))}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={tr.home.show(place, statusSentence(tr, status, r.crewName))}
                style={styles.bubble}
              >
                <StepRing status={status}>
                  <Thumb uri={cardPhoto(r)} size={58} round />
                </StepRing>
                <View style={[styles.bubbleLabel, on && { backgroundColor: c.primary }]}>
                  <T v="caption" color={on ? c.onPrimary : c.ink} numberOfLines={1}>
                    {tr.status[status as 'pending']}
                  </T>
                </View>
              </Press>
            );
          })}
        </ScrollView>
      ) : null}
      <LiveCard report={chosen} onPress={() => onOpen(chosen)} />
    </View>
  );
}

/** A cleaned report is shown by its cleanup photo, when the crew sent one. */
const cardPhoto = (r: AnyReport) => (isCleaned(r) && afterPhoto(r)) || r.photoUrl;

function Thumb({ uri, size, round }: { uri?: string; size: number; round?: boolean }) {
  const c = useTheme();
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : 16 };
  return uri ? (
    <Image source={{ uri }} style={[shape, { backgroundColor: c.surface2 }]} />
  ) : (
    <View style={[shape, styles.center, { backgroundColor: c.surface2 }]}>
      <Icon name="bin" size={size * 0.42} color={c.muted} />
    </View>
  );
}

/** One report, in the order people ask: what is happening, where, and what comes next. */
function LiveCard({ report, onPress }: { report: AnyReport; onPress: () => void }) {
  const tr = useT();
  const c = useTheme();
  const status = report.status ?? 'pending';
  const place = report.address || typeLabel(tr, report.type);
  const sentence = statusSentence(tr, status, report.crewName);
  return (
    <Card onPress={onPress} accessibilityLabel={`${place}, ${sentence}`}>
      <View style={styles.liveRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="h2">{sentence}</T>
          <T v="small" muted numberOfLines={2}>
            {place} · {timeAgo(tr, report.updatedAt ?? report.createdAt)}
          </T>
        </View>
        <Thumb uri={cardPhoto(report)} size={64} />
        <Icon name="chevronRight" size={20} color={c.muted} />
      </View>
      <View style={{ marginTop: 16 }}>
        <Tracker status={status} />
      </View>
    </Card>
  );
}

const FIRST_POSTS = 3;

/** Reports around the city as posts: who and where, the photo, then thanks and comments. */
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
  const c = useTheme();
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [shown, setShown] = useState(FIRST_POSTS);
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
    setShown(FIRST_POSTS);
  };
  const [emptyTitle, emptyBody] = tr.home.feedEmpty[filter];
  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: 4 }}>
        <SectionHead title={tr.home.feed} />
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
          style={{ marginHorizontal: -space.xl }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: space.xl }}
        >
          {filters.map((f) => (
            <Chip key={f} label={tr.home.filters[f]} on={f === filter} onPress={() => pick(f)} />
          ))}
        </ScrollView>
      ) : null}
      {posts.length === 0 ? (
        <Empty
          scene={reports.length ? undefined : 'city'}
          icon="filter"
          title={emptyTitle}
          body={emptyBody}
          action={filter === 'all' ? undefined : tr.home.showAll}
          onAction={() => pick('all')}
        />
      ) : (
        posts.slice(0, shown).map((r) => <Post key={reportIdOf(r)} report={r} onOpen={onOpen} />)
      )}
      {posts.length > shown ? (
        <Button
          label={tr.home.more}
          variant="tonal"
          full
          onPress={() => setShown((n) => n + FIRST_POSTS)}
          style={{ backgroundColor: c.surface }}
        />
      ) : null}
    </View>
  );
}

function Post({ report, onOpen }: { report: AnyReport; onOpen: (r: AnyReport) => void }) {
  const tr = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const height = Math.min(340, Math.round((Math.min(width, maxContentWidth) - 64) * 0.62));
  const status = report.status ?? 'pending';
  const place = report.address || typeLabel(tr, report.type);
  const after = isCleaned(report) ? afterPhoto(report) : undefined;
  const when = report.completedAt ?? report.updatedAt ?? report.createdAt;
  return (
    <Card tone="plain" style={styles.post}>
      <Press
        onPress={() => onOpen(report)}
        accessibilityRole="button"
        accessibilityLabel={`${place}, ${tr.status.sentence[status]}`}
        style={{ borderRadius: radius.md, gap: 12 }}
      >
        <View style={styles.postHead}>
          <View style={[styles.postIcon, styles.center, { backgroundColor: c.surface2 }]}>
            <Icon name={report.type === 'dumping' ? 'dump' : 'bin'} size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="title" numberOfLines={2}>
              {place}
            </T>
            <T v="small" muted numberOfLines={1}>
              {[wardOf(report), timeAgo(tr, when)].filter(Boolean).join(' · ')}
            </T>
          </View>
          <View
            style={[
              styles.postStatus,
              { backgroundColor: isCleaned(report) ? c.barNow : c.surface2 },
            ]}
          >
            <Icon
              name={STATUS_ICON[status] ?? 'send'}
              size={16}
              color={isCleaned(report) ? brand.black : c.ink}
            />
            <T v="caption" color={isCleaned(report) ? brand.black : c.ink}>
              {tr.status[status as 'pending']}
            </T>
          </View>
        </View>
        {after ? (
          <BeforeAfter before={report.photoUrl} after={after} height={height} />
        ) : report.photoUrl ? (
          <Image
            source={{ uri: report.photoUrl }}
            style={{ height, borderRadius: radius.md, backgroundColor: c.surface2 }}
            accessibilityLabel={typeLabel(tr, report.type)}
          />
        ) : null}
        {report.description ? (
          <T v="body" numberOfLines={2}>
            {report.description}
          </T>
        ) : null}
      </Press>
      <ReportSocial report={report} />
    </Card>
  );
}

const STATUS_ICON: Record<string, IconName> = {
  pending: 'send',
  assigned: 'crew',
  in_progress: 'pin',
  resolved: 'checkCircle',
};

/**
 * "How a report travels": the four steps on the same ring the citizen's own photos get, so
 * it is already familiar when the first report goes out. Tap a step to read what happens.
 */
export function HowCard({ action, onAction }: { action?: string; onAction?: () => void }) {
  const tr = useT();
  const c = useTheme();
  const [at, setAt] = useState(0);
  const step = STEPS[at];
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
      {action && onAction ? (
        <Button label={action} icon="camera" onPress={onAction} full style={{ marginTop: 18 }} />
      ) : null}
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

/** Cleaned reports nearby as before-and-after cards; one sideways row on phones. */
export function CleanedFeed({
  reports,
  onSeeAll,
  onOpen,
  emptyTitle,
  emptyBody,
}: {
  reports: AnyReport[];
  onSeeAll?: () => void;
  onOpen?: (r: AnyReport) => void;
  emptyTitle: string;
  emptyBody: string;
}) {
  const tr = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const cardW = Math.min(width * 0.78, 300);
  return (
    <View style={{ gap: space.md }}>
      <SectionHead
        title={tr.home.near}
        action={reports.length ? tr.common.seeAll : undefined}
        onAction={onSeeAll}
      />
      {reports.length === 0 ? (
        <Empty scene="city" title={emptyTitle} body={emptyBody} />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12, paddingRight: space.xl }}
          style={{ marginRight: -space.xl }}
        >
          {reports.slice(0, 8).map((r) => (
            <Press
              key={reportIdOf(r)}
              onPress={onOpen ? () => onOpen(r) : undefined}
              style={{ width: cardW, borderRadius: radius.card }}
              accessibilityRole="button"
            >
              <BeforeAfter before={r.photoUrl as string | undefined} after={afterPhoto(r)} />
              <T v="title" style={{ marginTop: 10 }} numberOfLines={1}>
                {r.address || typeLabel(tr, r.type)}
              </T>
              <T v="small" muted numberOfLines={1}>
                {tr.status.resolved}{' '}
                {timeAgo(tr, (r.completedAt as string) ?? (r.updatedAt as string))}
                {wardOf(r) ? ` · ${wardOf(r)}` : ''}
              </T>
              <View style={styles.rx}>
                <View style={styles.rxItem}>
                  <Icon name="heart" size={18} color={c.muted} />
                  <T v="small" muted>
                    {r.likeCount ?? 0}
                  </T>
                </View>
                <View style={styles.rxItem}>
                  <Icon name="chat" size={18} color={c.muted} />
                  <T v="small" muted>
                    {(r.comments as unknown[] | undefined)?.length ?? 0}
                  </T>
                </View>
              </View>
            </Press>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 380,
    borderRadius: radius.hero,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: brand.forest,
  },
  heroShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(12,24,16,0.42)',
    borderRadius: radius.hero,
  },
  chip: {
    position: 'absolute',
    top: 16,
    left: 16,
    height: 34,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 17,
    backgroundColor: brand.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '80%',
  },
  heroBody: { padding: 20, paddingTop: 0 },
  heroActions: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  strip: {
    minHeight: 88,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: brand.forest,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingLeft: 20,
    paddingRight: 14,
  },
  stripPhoto: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  stripKey: {
    height: 52,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: brand.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  bubble: { width: 84, alignItems: 'center', gap: 6, paddingVertical: 4, borderRadius: 20 },
  bubbleLabel: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  post: { padding: 12, gap: 12 },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  postIcon: { width: 44, height: 44, borderRadius: 22 },
  postStatus: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  howNow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14 },
  howIcon: { width: 68, height: 68, borderRadius: 34 },
  howRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  howStep: { flex: 1, minHeight: 48, justifyContent: 'center', gap: 8, borderRadius: 12 },
  rx: { flexDirection: 'row', gap: 16, marginTop: 4 },
  rxItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
