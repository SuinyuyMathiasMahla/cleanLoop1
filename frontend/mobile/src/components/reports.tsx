import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Card, StepRing, stepOf } from '@/ui/blocks';
import { Icon, IconName, T } from '@/ui/core';
import { useGrid } from '@/ui/grid';
import { useTheme } from '@/theme/theme';
import { font, radius, space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';
import type { ReportSteps } from '@/services/api';
import { AnyReport, afterPhoto, isCleaned, statusSentence, stepRows } from '@/utils/reports';

/** A cleaned report is shown by its cleanup photo, when the crew sent one. */
export const cardPhoto = (r: AnyReport) => (isCleaned(r) && afterPhoto(r)) || r.photoUrl;

export function Thumb({
  uri,
  size,
  round,
  icon = 'bin',
}: {
  uri?: string;
  size: number;
  round?: boolean;
  icon?: IconName;
}) {
  const c = useTheme();
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : 16 };
  return uri ? (
    <Image source={{ uri }} style={[shape, { backgroundColor: c.surface2 }]} />
  ) : (
    <View style={[shape, styles.center, { backgroundColor: c.surface2 }]}>
      <Icon name={icon} size={size * 0.42} color={c.muted} />
    </View>
  );
}

/** A report in a list: its photo in the four-step ring, the place and what is happening. */
export function ReportCard({ report, onPress }: { report: AnyReport; onPress?: () => void }) {
  const tr = useT();
  const c = useTheme();
  const status = report.status ?? 'pending';
  const place = report.address || typeLabel(tr, report.type);
  const sentence = statusSentence(tr, status, report.crewName);
  return (
    <Card onPress={onPress} style={styles.row} accessibilityLabel={`${place}, ${sentence}`}>
      <StepRing status={status} size={68}>
        <Thumb uri={cardPhoto(report)} size={54} round />
      </StepRing>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title" numberOfLines={2}>
          {place}
        </T>
        <T v="small" numberOfLines={1}>
          {sentence}
        </T>
        <T v="caption" muted numberOfLines={1}>
          {timeAgo(tr, report.completedAt ?? report.updatedAt ?? report.createdAt)}
        </T>
      </View>
      {onPress ? <Icon name="chevronRight" size={20} color={c.muted} /> : null}
    </Card>
  );
}

const STEP_ICON: IconName[] = ['send', 'crew', 'broom', 'check'];

/**
 * A report as a thread: every step with its time, oldest first, down a phone or across a wide
 * page, and what was said or
 * photographed at that step. Steps still ahead stay faint; the next one says what happens.
 */
export function StepThread({
  status,
  steps,
  extra = {},
  guest,
}: {
  status: string;
  steps: ReportSteps;
  /** Something to show under a step: the note with the first, the photos with the last. */
  extra?: { [step in keyof ReportSteps]?: React.ReactNode };
  /** Without an account there are no alerts, so the last step says to come back. */
  guest?: boolean;
}) {
  const tr = useT();
  const c = useTheme();
  const at = stepOf(status);
  const rows = stepRows(tr, steps, status);
  const { wide, gap } = useGrid();
  const ahead = (i: number) => (guest && i === 3 ? tr.guest.cleanedNext : tr.home.howSteps[i]);
  const dot = (i: number) => {
    const now = i === at;
    const reached = rows[i].reached;
    return (
      <View
        style={[
          styles.dot,
          styles.center,
          reached
            ? { backgroundColor: now ? c.primary : c.avatar }
            : { borderWidth: 1.5, borderColor: c.line },
        ]}
      >
        <Icon
          name={STEP_ICON[i]}
          size={18}
          color={reached ? (now ? c.onPrimary : c.onAvatar) : c.muted}
        />
      </View>
    );
  };
  const words = (i: number) => {
    const row = rows[i];
    const more = extra[row.key as keyof ReportSteps];
    return (
      <>
        <T
          v="label"
          color={row.reached ? c.ink : c.muted}
          style={[{ marginTop: 2 }, i === at && { fontFamily: font.bold }]}
        >
          {row.label}
        </T>
        <T v="small" muted>
          {i === at + 1 ? ahead(i) : row.value}
        </T>
        {row.reached && more ? <View style={{ marginTop: 8 }}>{more}</View> : null}
      </>
    );
  };
  if (wide) {
    return (
      <View accessibilityRole="list" style={{ flexDirection: 'row', gap }}>
        {rows.map((row, i) => (
          <View key={row.key} style={{ flex: 1, gap: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap }}>
              {dot(i)}
              {i === rows.length - 1 ? null : (
                <View style={[styles.across, { backgroundColor: i < at ? c.barDone : c.line }]} />
              )}
            </View>
            <View style={{ gap: 2, paddingRight: space.md }}>{words(i)}</View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View accessibilityRole="list">
      {rows.map((row, i) => {
        const last = i === rows.length - 1;
        return (
          <View key={row.key} style={styles.step}>
            <View style={{ alignItems: 'center' }}>
              {dot(i)}
              {last ? null : (
                <View style={[styles.line, { backgroundColor: i < at ? c.barDone : c.line }]} />
              )}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : space.xl, gap: 2 }}>{words(i)}</View>
          </View>
        );
      })}
    </View>
  );
}

/** Something a person wrote, as a message in the thread. */
export function Said({ children }: { children: string }) {
  const c = useTheme();
  return (
    <View style={[styles.said, { backgroundColor: c.surface }]}>
      <T v="body">{children}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    padding: 12,
    paddingRight: 14,
    flexGrow: 1,
  },
  step: { flexDirection: 'row', gap: 14 },
  dot: { width: 36, height: 36, borderRadius: 18 },
  line: { width: 2, flex: 1, marginVertical: 4, borderRadius: 1 },
  across: { height: 2, flex: 1, borderRadius: 1 },
  said: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderTopLeftRadius: 4,
  },
});
