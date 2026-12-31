import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getApiErrorMessage, reportsApi, ReportStatusView } from '@/services/api';
import { useGuestReportStore } from '@/store/guestReportStore';
import { GuestReports } from '@/components/GuestReports';
import { StepThread } from '@/components/reports';
import { HowCard } from '@/components/home';
import { BackHeader } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { useGrid } from '@/ui/grid';
import { Button } from '@/ui/Button';
import { Banner, Skeleton, Tracker } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { T } from '@/ui/core';
import { radius, space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { timeAgo, useT } from '@/i18n';
import { statusSentence } from '@/utils/reports';

/** Following a report without an account: type its code, or pick one sent from this phone. */
export default function StatusScreen() {
  const tr = useT();
  const city = useCity();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [result, setResult] = useState<ReportStatusView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  const { beside } = useGrid();
  const { style, shake } = useShake();
  const { reports, forget, load } = useGuestReportStore();

  useEffect(() => {
    load();
  }, [load]);

  const saved = reports.find((r) => r.code === code.trim());
  const codeErr = code.trim() ? undefined : tr.guest.codeNeeded;

  async function check(value = code) {
    setTried(true);
    setError('');
    if (!value.trim()) return shake();
    setLoading(true);
    try {
      const { data } = await reportsApi.checkStatus(value.trim());
      setResult(data);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setResult(null);
      setError(/not found|404/i.test(msg) ? tr.guest.notFound : msg);
      shake();
    } finally {
      setLoading(false);
    }
  }

  function another() {
    setResult(null);
    setCode('');
    setError('');
    setTried(false);
  }

  function open(value: string) {
    setCode(value);
    check(value);
  }

  useEffect(() => {
    if (params.code) check(params.code);
    // Only on arrival with a code from the report flow or the first screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code]);

  if (result) {
    return (
      <FieldPage
        header={<BackHeader title={saved?.address ?? tr.guest.statusTitle} />}
        refreshing={loading}
        onRefresh={() => check()}
        field={
          <View style={{ gap: space.xl }}>
            <View style={{ gap: 8 }}>
              <T
                v={beside ? 'display' : 'h1'}
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
              >
                {statusSentence(tr, result.status, result.crewName)}
              </T>
              <T v="body" muted>
                {tr.guest.message(city.name)[result.status] ?? ''}
              </T>
              {(result.siteReports ?? 1) > 1 ? (
                <T v="body" muted>
                  {tr.detail.siteReports(result.siteReports ?? 1)}
                </T>
              ) : null}
              <T v="small" muted selectable>
                {tr.guest.updated(timeAgo(tr, result.updatedAt))} · {code.trim().toUpperCase()}
              </T>
            </View>
            <View style={{ maxWidth: 480 }}>
              <Tracker status={result.status} />
            </View>
          </View>
        }
      >
        {result.steps ? <StepThread guest status={result.status} steps={result.steps} /> : null}
        <View style={beside ? styles.actions : { gap: space.sm }}>
          <Button label={tr.guest.another} variant="tonal" onPress={another} />
          {saved ? (
            <Button
              label={tr.guest.forget}
              icon="trash"
              variant="outline"
              onPress={() => {
                forget(saved.code);
                another();
              }}
            />
          ) : null}
        </View>
      </FieldPage>
    );
  }

  return (
    <FieldPage
      header={<BackHeader />}
      field={
        <View style={{ gap: space.xl, maxWidth: 640 }}>
          <View style={{ gap: 6 }}>
            <T v={beside ? 'display' : 'h1'} accessibilityRole="header">
              {tr.guest.statusTitle}
            </T>
            <T v="body" muted>
              {tr.guest.statusSub}
            </T>
          </View>
          <Animated.View style={[{ gap: space.md }, style]}>
            <View style={beside ? styles.search : { gap: space.md }}>
              <View style={beside && { flex: 1 }}>
                <Field
                  label={tr.guest.codeLabel}
                  value={code}
                  onChangeText={setCode}
                  error={codeErr}
                  showError={tried}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={() => check()}
                  icon="search"
                />
              </View>
              <Button
                label={tr.guest.check}
                variant="light"
                onPress={() => check()}
                state={loading ? 'loading' : 'idle'}
              />
            </View>
            {error ? <Banner icon="danger" text={error} /> : null}
          </Animated.View>
        </View>
      }
    >
      {loading ? (
        <Skeleton height={160} r={radius.card} />
      ) : reports.length ? (
        <GuestReports onOpen={open} />
      ) : (
        <HowCard page />
      )}
    </FieldPage>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  actions: { flexDirection: 'row', gap: space.md },
});
