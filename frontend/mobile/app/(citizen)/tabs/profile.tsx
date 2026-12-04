import React, { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { ProfileView } from '@/components/ProfileView';
import { useReportStore } from '@/store/reportStore';
import { formatDate, useT } from '@/i18n';
import { AnyReport, firstReportDate, isCleaned, wardOf } from '@/utils/reports';

export default function CitizenProfile() {
  const tr = useT();
  const myReports = useReportStore((s) => s.myReports);
  const fetchMyReports = useReportStore((s) => s.fetchMyReports);

  useFocusEffect(
    useCallback(() => {
      fetchMyReports();
    }, [fetchMyReports]),
  );

  const cleaned = myReports.filter(isCleaned).length;
  const first = firstReportDate(myReports);
  const wards = Array.from(
    new Set((myReports as AnyReport[]).map(wardOf).filter((w): w is string => !!w)),
  ).slice(0, 4);

  return (
    <ProfileView
      role="citizen"
      since={
        first
          ? tr.profile.since(formatDate(tr, first, { month: 'long', year: 'numeric' }))
          : tr.profile.none
      }
      impact={
        myReports.length
          ? {
              headline: [tr.profile.reports(myReports.length), tr.profile.cleaned(cleaned)],
              sub: tr.profile.onTheirWay(myReports.length - cleaned),
              chips: wards,
            }
          : { headline: [tr.profile.reports(0), tr.profile.cleaned(0)], sub: tr.profile.none }
      }
    />
  );
}
