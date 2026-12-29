import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useReportStore } from '@/store/reportStore';
import { Screen } from '@/ui/Screen';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Skeleton } from '@/ui/blocks';
import { RingMark, Wordmark } from '@/ui/Logo';
import { CleanedFeed, HeroCard, HowCard } from '@/components/home';
import { OutboxCard } from '@/components/OutboxCard';
import { useThemeStore } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { isCleaned, newestFirst } from '@/utils/reports';

const THEME_ICON = { system: 'system', light: 'sun', dark: 'moon' } as const;

export default function GuestLanding() {
  const router = useRouter();
  const tr = useT();
  const pref = useThemeStore((s) => s.pref);
  const cycle = useThemeStore((s) => s.cycle);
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
            <Wordmark size={23} />
          </View>
          <View style={styles.brand}>
            <IconButton icon={THEME_ICON[pref]} label={tr.theme[pref]} onPress={cycle} />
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
          place="Buea"
          title={tr.guest.hero}
          sub={tr.guest.heroSub}
          action={tr.home.report}
          onAction={() => router.navigate('/(guest)/report')}
        />
        <OutboxCard kind="guest" />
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
            emptyBody={tr.home.feedEmptyGuest}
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
