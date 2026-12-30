import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackHeader, Screen } from '@/ui/Screen';
import { LangButton, ThemeButton } from '@/ui/Switchers';
import { RingMark, Wordmark } from '@/ui/Logo';
import { T } from '@/ui/core';
import { space } from '@/theme/tokens';

/** Shared frame for sign in, sign up and verification: slim header, big heavy title. */
export function AuthFrame({
  title,
  sub,
  children,
  onBack,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
  onBack?: () => void;
}) {
  const router = useRouter();
  return (
    <Screen
      header={
        <BackHeader
          onBack={
            onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/(guest)')))
          }
          right={
            <>
              <LangButton />
              <ThemeButton />
            </>
          }
        />
      }
    >
      <View style={styles.body}>
        <View style={styles.brand}>
          <RingMark size={36} />
          <Wordmark size={27} />
        </View>
        <View style={{ gap: 8 }}>
          <T v="h1" style={{ fontSize: 36, lineHeight: 38 }} accessibilityRole="header">
            {title}
          </T>
          {sub ? (
            <T v="body" muted>
              {sub}
            </T>
          ) : null}
        </View>
        {children}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  body: { gap: space.xl, paddingTop: space.sm, maxWidth: 480, width: '100%', alignSelf: 'center' },
});
