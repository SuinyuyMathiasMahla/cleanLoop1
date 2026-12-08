import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { reportsApi, getApiErrorMessage } from '@/services/api';
import { useReportStore } from '@/store/reportStore';
import { BackHeader, Screen } from '@/ui/Screen';
import { Banner, BeforeAfter, Card, Group, Row, Skeleton, Tracker } from '@/ui/blocks';
import { Icon, T } from '@/ui/core';
import { ReportSocial } from '@/components/ReportSocial';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { formatDuration, formatTime, timeAgo, typeLabel, useT, dayLabel } from '@/i18n';
import {
  AnyReport,
  afterPhoto,
  isCleaned,
  reportIdOf,
  statusSentence,
  stepRows,
  wardOf,
} from '@/utils/reports';

/** Report detail, "headline first": the status as a sentence, then the tracker. */
export default function ReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tr = useT();
  const c = useTheme();
  const cached = useReportStore((s) =>
    [...s.myReports, ...s.publicReports].find((r) => reportIdOf(r) === id),
  );
  const [report, setReport] = useState<AnyReport | undefined>(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [steps, setSteps] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await reportsApi.getById(String(id));
      setReport(data.report);
    } catch (err) {
      if (!cached) setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, cached]);

  useEffect(() => {
    load();
  }, [load]);

  const done = report ? isCleaned(report) : false;
  const status = report?.status ?? 'pending';
  const photo = report?.photoUrl as string | undefined;
  const lat = Number(report?.lat);
  const lng = Number(report?.lng);
  const hasPlace = Number.isFinite(lat) && Number.isFinite(lng) && report?.lat != null;

  function openMaps() {
    const q = `${lat},${lng}`;
    const url = Platform.select({
      ios: `maps:0,0?q=${q}`,
      android: `geo:0,0?q=${q}`,
      default: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`,
    });
    Linking.openURL(url!).catch(() => {});
  }

  return (
    <Screen header={<BackHeader />} refreshing={loading && !!report} onRefresh={load}>
      {!report ? (
        loading ? (
          <View style={{ gap: space.lg }}>
            <Skeleton height={80} width="70%" />
            <Skeleton height={20} />
            <Skeleton height={120} r={24} />
          </View>
        ) : (
          <Banner icon="danger" text={error || tr.common.error} onPress={load} />
        )
      ) : (
        <View style={{ gap: space.xl }}>
          <View>
            <T v="h1" style={{ fontSize: 38, lineHeight: 40 }} accessibilityRole="header">
              {done ? tr.detail.cleanedThanks : statusSentence(tr, status, report.crewName)}
            </T>
            <T v="body" muted style={{ marginTop: 8 }}>
              {done && report.completedAt && report.createdAt
                ? `${tr.reports.cleanedIn(formatDuration(report.createdAt as string, report.completedAt as string))} · ${dayLabel(tr, report.completedAt as string)}`
                : `${tr.detail.updated(timeAgo(tr, (report.updatedAt as string) ?? (report.createdAt as string)))} · ${tr.detail.reportedAgo(timeAgo(tr, report.createdAt as string))}`}
            </T>
          </View>

          <Tracker status={status} />

          {done && afterPhoto(report) ? (
            <BeforeAfter before={photo} after={afterPhoto(report)} height={220} />
          ) : (
            <Card style={styles.pcard}>
              {photo ? (
                <Image
                  source={{ uri: photo }}
                  style={styles.pimg}
                  accessibilityLabel={typeLabel(tr, report.type)}
                />
              ) : null}
              <View style={{ flex: 1, gap: 4 }}>
                <T v="title">{typeLabel(tr, report.type)}</T>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <Icon name="pin" size={16} color={c.muted} />
                  <T v="small" muted style={{ flex: 1 }} numberOfLines={2}>
                    {[report.address, wardOf(report as AnyReport)].filter(Boolean).join(', ')}
                  </T>
                </View>
                {report.description ? (
                  <T v="small" style={{ fontStyle: 'italic' }} numberOfLines={3}>
                    “{report.description as string}”
                  </T>
                ) : null}
              </View>
            </Card>
          )}

          <Group>
            {hasPlace ? <Row icon="map" label={tr.detail.openMaps} onPress={openMaps} /> : null}
            <Row icon="reports" label={tr.detail.steps} onPress={() => setSteps((s) => !s)} />
            {steps && report.steps
              ? stepRows(tr, report.steps).map((row) => (
                  <Row
                    key={row.key}
                    label={row.label}
                    value={
                      row.at
                        ? `${dayLabel(tr, row.at)} ${formatTime(tr, row.at)}`
                        : tr.detail.notYet
                    }
                    chevron={false}
                  />
                ))
              : null}
            {steps && report.trackingCode ? (
              <Row label={tr.detail.code} value={report.trackingCode} chevron={false} />
            ) : null}
            {/* Older API versions send no step times: show what the report itself has */}
            {steps && !report.steps ? (
              <Row
                label={tr.detail.sent}
                value={
                  report.createdAt
                    ? `${dayLabel(tr, report.createdAt as string)} ${formatTime(tr, report.createdAt as string)}`
                    : ''
                }
                chevron={false}
              />
            ) : null}
            {steps && !report.steps && report.updatedAt ? (
              <Row
                label={tr.detail.lastUpdate}
                value={`${dayLabel(tr, report.updatedAt as string)} ${formatTime(tr, report.updatedAt as string)}`}
                chevron={false}
              />
            ) : null}
            {steps && !report.steps && report.completedAt ? (
              <Row
                label={tr.detail.cleaned}
                value={`${dayLabel(tr, report.completedAt as string)} ${formatTime(tr, report.completedAt as string)}`}
                chevron={false}
              />
            ) : null}
          </Group>

          <ReportSocial report={report} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pcard: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  pimg: { width: 88, height: 88, borderRadius: radius.md },
});
