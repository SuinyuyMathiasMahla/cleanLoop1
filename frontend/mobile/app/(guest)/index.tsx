import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useCity } from '@/store/cityStore';
import { useReportStore } from '@/store/reportStore';
import { Screen } from '@/ui/Screen';
import { Button } from '@/ui/Button';
import { LangButton, ThemeButton } from '@/ui/Switchers';
import { Banner, Skeleton } from '@/ui/blocks';
import { RingMark, Wordmark } from '@/ui/Logo';
import { CleanedFeed, HeroCard, HowCard } from '@/components/home';
import { GuestReports } from '@/components/GuestReports';
import { OutboxCard } from '@/components/OutboxCard';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { isCleaned, newestFirst } from '@/utils/reports';

export default function GuestLanding() {
  const router = useRouter();
  const tr = useT();
  const city = useCity();
  const { width } = useWindowDimensions();
  const { publicReports, fetchPublicReports, isLoading, error } = useReportStore();

  useEffect(() => {
    fetchPublicReports();
  }, [fetchPublicReports]);
  const refresh = useCallback(() => fetchPublicReports(), [fetchPublicReports]);
  const feed = useMemo(() => newestFirst(publicReports.filter(isCleaned)), [publicReports]);

  return (
    <Screen
      refreshing={isLoading}
      onRefresh={refresh}
      header={
        <View style={styles.header}>
          <View style={styles.brand}>
            <RingMark size={30} />
            {/* Two switches and sign in leave no room for the name on the smallest phones */}
            {width >= 412 ? <Wordmark size={23} /> : null}
          </View>
          <View style={styles.brand}>
            <LangButton />
            <ThemeButton />
            <Button
              label={tr.common.signIn}
              small
              variant="tonal"
              onPress={() => router.navigate('/auth/login')}
            />
          </View>
        </View>
      }
    >
      <View style={{ gap: space.xl }}>
        <HeroCard
          title={tr.guest.hero}
          sub={tr.guest.heroSub}
          action={tr.home.report}
          onAction={() => router.navigate('/(guest)/report')}
        />
        <OutboxCard kind="guest" />
        <GuestReports
          limit={2}
          onOpen={(code) => router.navigate({ pathname: '/(guest)/status', params: { code } })}
        />
        <View style={styles.row}>
          <Button
            label={tr.common.signUp}
            onPress={() => router.navigate('/auth/register')}
            style={{ flexGrow: 1 }}
          />
          <Button
            label={tr.guest.status}
            variant="tonal"
            icon="search"
            onPress={() => router.navigate('/(guest)/status')}
            style={{ flexGrow: 1 }}
          />
        </View>
        {error ? <Banner icon="offline" text={tr.common.slow} onPress={refresh} /> : null}
        {isLoading && publicReports.length === 0 ? (
          <Skeleton height={220} r={24} />
        ) : (
          <CleanedFeed
            reports={feed}
            emptyTitle={tr.home.quietTitle}
            emptyBody={tr.home.feedEmptyGuest(city.name)}
          />
        )}
        <HowCard />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', gap: space.md, flexWrap: 'wrap' },
});
