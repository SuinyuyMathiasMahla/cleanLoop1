import React, { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Impact, ProfileView } from '@/components/ProfileView';
import { useReportStore } from '@/store/reportStore';
import { useCity } from '@/store/cityStore';
import { formatDate, formatDuration, useT } from '@/i18n';
import { AnyReport, firstReportDate, isCleaned, wardOf } from '@/utils/reports';
import { typicalCleanMs } from '@/utils/impact';

const MAX_PAGES = 10;

export default function CitizenProfile() {
  const tr = useT();
  const city = useCity();
  const myReports = useReportStore((s) => s.myReports);

  // The totals count every report, so all pages are read, up to a sensible end
  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        const store = useReportStore.getState;
        await store().fetchMyReports();
        for (let i = 0; live && i < MAX_PAGES && store().myNextKey; i += 1) {
          await store().loadMoreMyReports();
        }
      })();
      return () => {
        live = false;
      };
    }, []),
  );

  const cleaned = myReports.filter(isCleaned).length;
  const first = firstReportDate(myReports);
  const wards = Array.from(
    new Set((myReports as AnyReport[]).map(wardOf).filter((w): w is string => !!w)),
  ).slice(0, 4);
  const usual = typicalCleanMs(myReports);
  const facts: Impact['facts'] = [];
  if (usual) {
    const from = new Date(0).toISOString();
    facts.push({
      icon: 'clock',
      label: tr.profile.typical,
      value: formatDuration(from, new Date(usual).toISOString()),
    });
  }
  if (wards.length) facts.push({ icon: 'pin', label: tr.profile.areas, value: wards.join(', ') });

  return (
    <ProfileView
      role="citizen"
      since={
        first
          ? tr.profile.since(formatDate(tr, first, { month: 'long', year: 'numeric' }))
          : tr.profile.newHere
      }
      impact={
        myReports.length
          ? {
              headline: [tr.profile.reports(myReports.length), tr.profile.cleaned(cleaned)],
              sub: tr.profile.onTheirWay(myReports.length - cleaned, city.name),
              facts,
              share: cleaned
                ? tr.profile.shareText(myReports.length, cleaned, city.name)
                : undefined,
            }
          : // No zeros for a new account: what the card will show, and the first step.
            { headline: tr.profile.freshHeadline, sub: tr.profile.none }
      }
    />
  );
}
