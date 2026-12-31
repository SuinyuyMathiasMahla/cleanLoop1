import React, { useCallback, useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useCity } from '@/store/cityStore';
import { useReportStore } from '@/store/reportStore';
import { useGrid } from '@/ui/grid';
import { FieldPage } from '@/ui/FieldPage';
import { Button } from '@/ui/Button';
import { LangButton, ThemeButton } from '@/ui/Switchers';
import { Banner, Skeleton } from '@/ui/blocks';
import { AskField, CleanedFeed, HowCard, JoinCard } from '@/components/home';
import { GuestReports } from '@/components/GuestReports';
import { OutboxCard } from '@/components/OutboxCard';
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
  const { columns } = useGrid();
  const join = () => router.navigate('/auth/register');
  const feed = useMemo(() => newestFirst(publicReports.filter(isCleaned)), [publicReports]);

  return (
    <FieldPage
      refreshing={isLoading}
      onRefresh={refresh}
      // Two switches and sign in leave no room for the name on the smallest phones
      shortBrand={width < 412}
      actions={
        <>
          <LangButton />
          <ThemeButton />
          <Button
            label={tr.common.signIn}
            small
            variant="tonal"
            onPress={() => router.navigate('/auth/login')}
          />
        </>
      }
      field={
        <AskField
          title={tr.guest.hero}
          sub={tr.guest.heroSub}
          onReport={() => router.navigate('/(guest)/report')}
          secondary={{
            label: tr.guest.status,
            onPress: () => router.navigate('/(guest)/status'),
          }}
        />
      }
    >
      <OutboxCard kind="guest" />
      <GuestReports
        limit={2}
        onOpen={(code) => router.navigate({ pathname: '/(guest)/status', params: { code } })}
      />
      {error ? <Banner icon="offline" text={tr.common.slow} onPress={refresh} /> : null}
      {isLoading && publicReports.length === 0 ? (
        <Skeleton height={280} r={24} />
      ) : (
        <CleanedFeed
          reports={feed}
          emptyTitle={tr.home.quietTitle}
          emptyBody={tr.home.feedEmptyGuest(city.name)}
        >
          <JoinCard onJoin={join} tile />
        </CleanedFeed>
      )}
      <HowCard page />
      {feed.length === 0 || feed.length >= columns ? <JoinCard onJoin={join} /> : null}
    </FieldPage>
  );
}
