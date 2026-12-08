import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { reportsApi, getApiErrorMessage } from '@/services/api';
import { BackHeader, Screen } from '@/ui/Screen';
import { Button } from '@/ui/Button';
import { Banner, Card, Tracker } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { T } from '@/ui/core';
import { space } from '@/theme/tokens';
import { dayLabel, formatTime, timeAgo, useT } from '@/i18n';
import type { ReportStatusView } from '@/services/api';
import { statusSentence, stepRows } from '@/utils/reports';

type StatusResult = ReportStatusView;

export default function StatusScreen() {
  const tr = useT();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [result, setResult] = useState<StatusResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  const { style, shake } = useShake();
  const codeErr = code.trim() ? undefined : tr.guest.codeNeeded;

  async function check(value = code) {
    setTried(true);
    setError('');
    setResult(null);
    if (!value.trim()) return shake();
    setLoading(true);
    try {
      const { data } = await reportsApi.checkStatus(value.trim());
      setResult(data);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(/not found|404/i.test(msg) ? tr.guest.notFound : msg);
      shake();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (params.code) check(params.code);
    // Only on arrival with a code from the report flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code]);

  return (
    <Screen header={<BackHeader />}>
      <View style={{ gap: space.xl }}>
        <View style={{ gap: 6 }}>
          <T v="h1" accessibilityRole="header">
            {tr.guest.statusTitle}
          </T>
          <T v="body" muted>
            {tr.guest.statusSub}
          </T>
        </View>
        <View style={[{ gap: space.md }, style as object]}>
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
          <Button
            label={tr.guest.check}
            onPress={() => check()}
            state={loading ? 'loading' : 'idle'}
            full
          />
        </View>
        {error ? <Banner icon="danger" text={error} /> : null}
        {result ? (
          <Card style={{ gap: space.lg }}>
            <T v="h2" accessibilityLiveRegion="polite">
              {statusSentence(tr, result.status, result.crewName)}
            </T>
            <Tracker status={result.status} />
            <T v="body">{tr.guest.message[result.status] ?? ''}</T>
            {result.steps ? (
              <View style={{ gap: 8 }}>
                {stepRows(tr, result.steps).map((row) => (
                  <View
                    key={row.key}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
                  >
                    <T v="small" muted={!row.at}>
                      {row.label}
                    </T>
                    <T v="small" muted>
                      {row.at
                        ? `${dayLabel(tr, row.at)} ${formatTime(tr, row.at)}`
                        : tr.detail.notYet}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
            <T v="small" muted>
              {tr.guest.updated(timeAgo(tr, result.updatedAt))}
            </T>
            <Button
              label={tr.guest.another}
              variant="tonal"
              onPress={() => {
                setResult(null);
                setCode('');
                setTried(false);
              }}
              full
            />
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}
