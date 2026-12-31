import React, { useCallback, useMemo } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Avatar } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { ThemeButton } from '@/ui/Switchers';
import { Banner, Skeleton } from '@/ui/blocks';
import { AskField, FollowField, HowCard, NeighbourFeed, SayField } from '@/components/home';
import { OutboxCard } from '@/components/OutboxCard';
import { useReportStore } from '@/store/reportStore';
import { timeAgo, typeLabel, useT } from '@/i18n';
import {
  AnyReport,
  followedReports,
  homeWard,
  isCleaned,
  newestFirst,
  reportIdOf,
} from '@/utils/reports';

/**
 * Home leads with what happened to the person's own reports, or with the way to send the first,
 * then shows what is around them. The camera key in the tab bar is always there to report.
 */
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

  let field: React.ReactNode;
  if (newcomer) {
    field = <AskField title={tr.home.hero} sub={tr.home.heroSub} onReport={report} />;
  } else if (followed.length) {
    const title =
      moving > 1
        ? tr.home.yoursMany(moving)
        : followed.length > 1
          ? tr.reports.title
          : tr.home.yours;
    field = <FollowField title={title} reports={followed} onOpen={open} onSeeAll={seeMine} />;
  } else if (myLoaded) {
    field = (
      <SayField
        title={tr.home.allDone}
        body={tr.home.allDoneBody(
          latest.address || typeLabel(tr, latest.type),
          timeAgo(tr, latest.completedAt ?? latest.updatedAt),
        )}
        action={tr.reports.title}
        onAction={seeMine}
      />
    );
  } else if (error) {
    field = (
      <SayField
        title={tr.home.unreachable}
        body={tr.home.unreachableBody}
        action={tr.common.retry}
        onAction={load}
      />
    );
  } else {
    field = <Skeleton height={220} r={24} />;
  }

  return (
    <FieldPage
      withNav
      refreshing={isLoading}
      onRefresh={load}
      actions={
        <>
          <ThemeButton />
          <Avatar onPress={() => router.navigate('/(citizen)/tabs/profile')} />
        </>
      }
      field={field}
    >
      <OutboxCard kind="citizen" />
      {error && myLoaded ? <Banner icon="offline" text={tr.common.slow} onPress={load} /> : null}
      {newcomer || (error && !publicLoaded) ? <HowCard page /> : null}
      {publicLoaded ? (
        <NeighbourFeed reports={publicReports} followed={followed} ward={ward} onOpen={open} />
      ) : !error ? (
        <Skeleton height={300} r={24} />
      ) : null}
    </FieldPage>
  );
}
