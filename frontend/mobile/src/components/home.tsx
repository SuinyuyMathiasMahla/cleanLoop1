import React from 'react';
import {
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, IconButton } from '@/ui/Button';
import { BeforeAfter, Card, Empty, SectionHead, Tracker } from '@/ui/blocks';
import { Icon, Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';
import { AnyReport, afterPhoto, reportIdOf, wardOf } from '@/utils/reports';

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

/** The citizen's current report as a plan card: photo, place, step bar. */
export function TrackerCard({ report, onPress }: { report: AnyReport; onPress?: () => void }) {
  const tr = useT();
  const c = useTheme();
  const photo = typeof report.photoUrl === 'string' ? report.photoUrl : undefined;
  const status = report.status ?? 'pending';
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${report.address ?? typeLabel(tr, report.type)}, ${tr.status.sentence[status]}`}
    >
      <View style={styles.trkRow}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.trkImg} />
        ) : (
          <View
            style={[
              styles.trkImg,
              { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
            ]}
          >
            <Icon name="bin" size={26} color={c.muted} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <T v="title" numberOfLines={1}>
            {report.address || typeLabel(tr, report.type)}
          </T>
          <T v="small" muted numberOfLines={1}>
            {tr.status.sentence[status]} ·{' '}
            {timeAgo(tr, (report.updatedAt as string) ?? (report.createdAt as string))}
          </T>
        </View>
        {onPress ? <Icon name="chevronRight" size={20} color={c.muted} /> : null}
      </View>
      <View style={{ marginTop: 16 }}>
        <Tracker status={status} />
      </View>
    </Card>
  );
}

/** "How a report travels": the four steps, taught before they are needed. */
export function HowCard({ action, onAction }: { action?: string; onAction?: () => void }) {
  const tr = useT();
  const c = useTheme();
  const icons = ['send', 'crew', 'pin', 'checkCircle'] as const;
  return (
    <Card>
      <T v="h2">{tr.home.how}</T>
      <T v="small" muted style={{ marginTop: 6 }}>
        {tr.home.howBody}
      </T>
      <View style={styles.howRow}>
        {tr.status.steps.map((s, i) => (
          <View key={s} style={{ flex: 1, gap: 8 }}>
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: i === 0 ? c.barDone : c.barOff,
              }}
            />
            <Icon name={icons[i]} size={24} />
            <T v="caption" style={{ fontFamily: 'Jost_600SemiBold' }} numberOfLines={1}>
              {s}
            </T>
          </View>
        ))}
      </View>
      {action && onAction ? (
        <Button label={action} icon="camera" onPress={onAction} full style={{ marginTop: 18 }} />
      ) : null}
    </Card>
  );
}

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
        <Empty title={emptyTitle} body={emptyBody} />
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
  trkRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  trkImg: { width: 56, height: 56, borderRadius: 16 },
  howRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  rx: { flexDirection: 'row', gap: 16, marginTop: 4 },
  rxItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
