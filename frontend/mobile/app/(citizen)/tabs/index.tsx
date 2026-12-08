import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Banner, NumberTile, SectionHead, Skeleton } from '@/ui/blocks';
import { CleanedFeed, HeroCard, HowCard, TrackerCard } from '@/components/home';
import { OutboxCard } from '@/components/OutboxCard';
import { useReportStore } from '@/store/reportStore';
import { useT } from '@/i18n';
import { space } from '@/theme/tokens';
import {
  activeReport,
  cleanedThisWeek,
  homeWard,
  isCleaned,
  newestFirst,
  reportIdOf,
} from '@/utils/reports';

export default function CitizenHome() {
  const router = useRouter();
  const tr = useT();
  const { publicReports, myReports, isLoading, error, fetchPublicReports, fetchMyReports } =
    useReportStore();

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
  const active = activeReport(myReports);
  const moving = myReports.filter((r) => !isCleaned(r)).length;
  const cleaned = myReports.filter(isCleaned).length;
  const feed = useMemo(() => newestFirst(publicReports.filter(isCleaned)), [publicReports]);
  const nearby = cleanedThisWeek(publicReports, ward).length;
  const firstLoad = isLoading && myReports.length === 0 && publicReports.length === 0;
  const report = () => router.navigate('/(citizen)/tabs/report');

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(citizen)/tabs/profile')} />}
      refreshing={isLoading}
      onRefresh={load}
    >
      <View style={styles.wrap}>
        <HeroCard
          place={ward ?? 'Buea'}
          title={tr.home.hero}
          sub={tr.home.heroSub}
          action={tr.home.report}
          onAction={report}
        />

        <OutboxCard kind="citizen" />

        {error ? <Banner icon="offline" text={tr.common.slow} onPress={load} /> : null}

        {firstLoad ? (
          <>
            <Skeleton height={130} r={24} />
            <Skeleton height={150} r={24} />
          </>
        ) : myReports.length === 0 ? (
          <HowCard action={tr.home.first} onAction={report} />
        ) : (
          <>
            {active ? (
              <View style={{ gap: space.md }}>
                <SectionHead
                  title={moving > 1 ? tr.home.yoursMany(moving) : tr.home.yours}
                  action={moving > 1 ? tr.common.seeAll : undefined}
                  onAction={() => router.navigate('/(citizen)/tabs/my-reports')}
                />
                <TrackerCard
                  report={active}
                  onPress={() => router.navigate(`/(citizen)/report/${reportIdOf(active)}`)}
                />
              </View>
            ) : null}
            <View style={{ gap: space.md }}>
              <SectionHead title={tr.home.impact} />
              <View style={styles.tiles}>
                <NumberTile
                  tone="hero"
                  value={cleaned}
                  suffix={`/${myReports.length}`}
                  label={tr.home.cleanedOf}
                  onPress={() => router.navigate('/(citizen)/tabs/my-reports')}
                />
                <NumberTile icon="crew" value={nearby} label={tr.home.nearCount} />
              </View>
            </View>
          </>
        )}

        {!firstLoad ? (
          <CleanedFeed
            reports={feed}
            onSeeAll={() => router.navigate('/(citizen)/tabs/my-reports?scope=community')}
            onOpen={(r) => router.navigate(`/(citizen)/report/${reportIdOf(r)}`)}
            emptyTitle={tr.home.quietTitle}
            emptyBody={tr.home.quietBody}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xl },
  tiles: { flexDirection: 'row', gap: space.md },
});
