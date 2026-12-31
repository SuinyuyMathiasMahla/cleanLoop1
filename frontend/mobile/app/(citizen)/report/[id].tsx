import React, { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { reportsApi, getApiErrorMessage } from '@/services/api';
import { useReportStore } from '@/store/reportStore';
import { BackHeader } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { WithPicture } from '@/ui/Columns';
import { useGrid } from '@/ui/grid';
import { BeforeAfter, PhotoRow, Skeleton, Tracker } from '@/ui/blocks';
import { Button } from '@/ui/Button';
import { Icon, T } from '@/ui/core';
import { SayField } from '@/components/home';
import { Said, StepThread } from '@/components/reports';
import { radius, space } from '@/theme/tokens';
import { dayLabel, formatDuration, timeAgo, typeLabel, useT } from '@/i18n';
import {
  AnyReport,
  afterPhoto,
  isCleaned,
  reportPhotos,
  reportIdOf,
  statusSentence,
  wardOf,
} from '@/utils/reports';
import { openInMaps, shareText } from '@/utils/links';

/** One report: its photo, where it stands, and the thread of everything that happened. */
export default function ReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tr = useT();
  const { beside } = useGrid();
  const cached = useReportStore((s) =>
    [...s.myReports, ...s.publicReports].find((r) => reportIdOf(r) === id),
  );
  const [report, setReport] = useState<AnyReport | undefined>(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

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

  if (!report) {
    return (
      <FieldPage
        header={<BackHeader />}
        field={
          loading ? (
            <View style={{ gap: space.lg }}>
              <Skeleton height={64} width="70%" />
              <Skeleton height={20} />
              <Skeleton height={200} r={radius.card} />
            </View>
          ) : (
            <SayField
              title={tr.detail.missing}
              body={error || tr.common.error}
              action={tr.common.retry}
              onAction={load}
            />
          )
        }
      />
    );
  }

  const done = isCleaned(report);
  const status = report.status ?? 'pending';
  const place = report.address || typeLabel(tr, report.type);
  const headline = done ? tr.detail.cleanedThanks : statusSentence(tr, status, report.crewName);
  const lat = Number(report.lat);
  const lng = Number(report.lng);
  const hasPlace = report.lat != null && Number.isFinite(lat) && Number.isFinite(lng);
  // Older API versions send no step times: use what the report itself has
  const steps = report.steps ?? {
    reported: report.createdAt ?? null,
    assigned: null,
    onSite: null,
    cleaned: report.completedAt ?? null,
  };
  const photos = reportPhotos(report);
  const beforeAfter = done && !!afterPhoto(report);
  const after = (report.evidencePhotoUrls ?? []).filter(Boolean);

  async function share() {
    const text = tr.detail.shareText(place, tr.status.sentence[status], report?.trackingCode);
    if ((await shareText(text)) === 'copied') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <FieldPage
      header={<BackHeader title={place} />}
      refreshing={loading}
      onRefresh={load}
      field={
        <WithPicture
          picture={
            photos.length || beforeAfter
              ? (width) =>
                  beforeAfter ? (
                    <BeforeAfter
                      before={photos[0]}
                      after={afterPhoto(report)}
                      height={beside ? 300 : 220}
                    />
                  ) : (
                    <PhotoRow
                      uris={photos}
                      label={typeLabel(tr, report.type)}
                      height={beside ? 300 : 220}
                      within={beside ? width : undefined}
                    />
                  )
              : undefined
          }
        >
          <View style={{ gap: space.xl }}>
            <View style={{ gap: 8 }}>
              <T v={beside ? 'display' : 'h1'} accessibilityRole="header">
                {headline}
              </T>
              <View style={styles.meta}>
                <Icon name="pin" size={18} />
                <T v="body" muted style={{ flex: 1 }}>
                  {[report.address, wardOf(report)].filter(Boolean).join(', ')}
                </T>
              </View>
              {(report.siteReports ?? 1) > 1 ? (
                <View style={styles.meta}>
                  <Icon name="group" size={18} />
                  <T v="body" muted style={{ flex: 1 }}>
                    {tr.detail.siteReports(report.siteReports ?? 1)}
                  </T>
                </View>
              ) : null}
              <T v="small" muted>
                {done && report.completedAt && report.createdAt
                  ? `${tr.reports.cleanedIn(formatDuration(report.createdAt, report.completedAt))} · ${dayLabel(tr, report.completedAt)}`
                  : tr.detail.updated(timeAgo(tr, report.updatedAt ?? report.createdAt))}
              </T>
            </View>

            <Tracker status={status} />

            <View style={styles.actions}>
              {hasPlace ? (
                <Button
                  label={tr.detail.openMaps}
                  icon="map"
                  variant="tonal"
                  small
                  onPress={() => openInMaps(lat, lng)}
                />
              ) : null}
              <Button
                label={copied ? tr.detail.copied : tr.detail.share}
                icon={copied ? 'check' : 'share'}
                variant="tonal"
                small
                onPress={share}
              />
            </View>
          </View>
        </WithPicture>
      }
    >
      <View style={{ gap: space.lg }}>
        <T v="h2" accessibilityRole="header">
          {tr.detail.story}
        </T>
        <StepThread
          status={status}
          steps={steps}
          extra={{
            // Beside the before and after at the top, which show the first photo of each
            reported:
              report.description || (beforeAfter && photos.length > 1) ? (
                <View style={{ gap: 8 }}>
                  {report.description ? <Said>{report.description}</Said> : null}
                  {beforeAfter ? (
                    <MorePhotos uris={photos.slice(1)} label={typeLabel(tr, report.type)} />
                  ) : null}
                </View>
              ) : undefined,
            cleaned:
              after.length > 1 ? (
                <MorePhotos uris={after.slice(1)} label={tr.reports.proofTitle} />
              ) : undefined,
          }}
        />
      </View>

      {report.trackingCode ? (
        <T v="small" muted selectable>
          {tr.detail.code}: {report.trackingCode}
        </T>
      ) : null}
    </FieldPage>
  );
}

/** The other photos of a step, small, under its line in the thread. */
function MorePhotos({ uris, label }: { uris: string[]; label: string }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {uris.map((uri) => (
        <Image key={uri} source={{ uri }} style={styles.small} accessibilityLabel={label} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  small: { width: 96, height: 96, borderRadius: radius.md },
});
