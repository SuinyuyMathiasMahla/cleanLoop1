import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { reportsApi, ReportStatusView } from '@/services/api';
import { useGuestReportStore } from '@/store/guestReportStore';
import { Card, SectionHead, StepRing } from '@/ui/blocks';
import { Cells } from '@/ui/Columns';
import { Icon, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';
import { statusSentence } from '@/utils/reports';

/** The reports a guest sent from this phone, each with where it stands now. */
export function GuestReports({
  limit,
  onOpen,
}: {
  limit?: number;
  onOpen: (code: string) => void;
}) {
  const tr = useT();
  const c = useTheme();
  const { reports, load } = useGuestReportStore();
  const [live, setLive] = useState<Record<string, ReportStatusView>>({});
  const shown = reports.slice(0, limit);
  const codes = shown.map((r) => r.code).join(' ');

  useEffect(() => {
    load();
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      for (const code of codes.split(' ').filter(Boolean)) {
        reportsApi
          .checkStatus(code)
          .then(({ data }) => setLive((all) => ({ ...all, [code]: data })))
          .catch(() => {}); // Offline: the card still shows the place and the code
      }
    }, [codes]),
  );

  if (!shown.length) return null;
  return (
    <View style={{ gap: space.md }}>
      <SectionHead title={tr.guest.mine} />
      <Cells>
        {shown.map((r) => {
          const now = live[r.code];
          const status = now?.status ?? 'pending';
          const place = r.address || typeLabel(tr, r.type);
          const line = now ? statusSentence(tr, status, now.crewName) : tr.outbox.code(r.code);
          return (
            <Card
              key={r.code}
              onPress={() => onOpen(r.code)}
              style={styles.row}
              accessibilityLabel={`${place}, ${line}`}
            >
              <StepRing status={status} size={60}>
                <Icon name={r.type === 'overflow_bin' ? 'bin' : 'dump'} size={26} />
              </StepRing>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="title" numberOfLines={2}>
                  {place}
                </T>
                <T v="small" numberOfLines={1}>
                  {line}
                </T>
                <T v="caption" muted numberOfLines={1}>
                  {timeAgo(tr, now?.updatedAt ?? r.sentAt)}
                  {now ? ` · ${r.code}` : ''}
                </T>
              </View>
              <Icon name="chevronRight" size={20} color={c.muted} />
            </Card>
          );
        })}
      </Cells>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    padding: 12,
    paddingRight: 14,
    flexGrow: 1,
  },
});
