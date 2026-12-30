import React, { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Banner, Empty, SectionHead, Skeleton } from '@/ui/blocks';
import { FollowedReports, HeroCard, HowCard, NeighbourFeed, ReportStrip } from '@/components/home';
import { OutboxCard } from '@/components/OutboxCard';
import { useReportStore } from '@/store/reportStore';
import { timeAgo, typeLabel, useT } from '@/i18n';
import { space } from '@/theme/tokens';
import {
  AnyReport,
  followedReports,
  homeWard,
  isCleaned,
  newestFirst,
  reportIdOf,
} from '@/utils/reports';

/** Home answers three things in order: report, what happened to mine, what is around me. */
export default function CitizenHome() {
  const router = useRouter();
  const tr = useT();
  const {
    publicReports,
    publicLoaded,
    myReports,
    myLoaded,
    isLoading,
    error,
    fetchPublicReports,
    fetchMyReports,
  } = useReportStore();

  const load = useCallback(() => {
    fetchPublicReports();
    fetchMyReports();
  }, [fetchPublicReports, fetchMyReports]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const ward = homeWard(myReports);
  const followed = useMemo(() => followedReports(myReports), [myReports]);
  const moving = followed.filter((r) => !isCleaned(r)).length;
  const latest = newestFirst(myReports)[0];
  const newcomer = myLoaded && myReports.length === 0;
  const report = () => router.navigate('/(citizen)/tabs/report');
  const open = (r: AnyReport) => router.navigate(`/(citizen)/report/${reportIdOf(r)}`);
  const seeMine = () => router.navigate('/(citizen)/tabs/my-reports');

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(citizen)/tabs/profile')} />}
      refreshing={isLoading}
      onRefresh={load}
    >
      <View style={{ gap: space.xl }}>
        {newcomer ? (
          <HeroCard
            place="Buea"
            title={tr.home.hero}
            sub={tr.home.heroSub}
            action={tr.home.report}
            onAction={report}
          />
        ) : (
          <ReportStrip onPress={report} />
        )}

        <OutboxCard kind="citizen" />

        {error && !myLoaded && !publicLoaded ? (
          <Empty
            icon="offline"
            title={tr.home.unreachable}
            body={tr.home.unreachableBody}
            action={tr.common.retry}
            onAction={load}
          />
        ) : error ? (
          <Banner icon="offline" text={tr.common.slow} onPress={load} />
        ) : null}

        {newcomer ? (
          <HowCard />
        ) : myLoaded ? (
          <View style={{ gap: space.md }}>
            <SectionHead
              title={
                moving > 1
                  ? tr.home.yoursMany(moving)
                  : followed.length > 1
                    ? tr.reports.title
                    : tr.home.yours
              }
              action={tr.common.seeAll}
              onAction={seeMine}
            />
            {followed.length ? (
              <FollowedReports reports={followed} onOpen={open} />
            ) : (
              <Empty
                scene="clean"
                title={tr.home.allDone}
                body={tr.home.allDoneBody(
                  latest.address || typeLabel(tr, latest.type),
                  timeAgo(tr, latest.completedAt ?? latest.updatedAt),
                )}
              />
            )}
          </View>
        ) : !error ? (
          <Skeleton height={210} r={24} />
        ) : null}

        {publicLoaded ? (
          <NeighbourFeed reports={publicReports} followed={followed} ward={ward} onOpen={open} />
        ) : !error ? (
          <Skeleton height={300} r={24} />
        ) : null}
      </View>
    </Screen>
  );
}
