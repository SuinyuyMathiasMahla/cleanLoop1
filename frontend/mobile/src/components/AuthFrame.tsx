import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackHeader, Screen } from '@/ui/Screen';
import { IconButton } from '@/ui/Button';
import { RingMark } from '@/ui/Logo';
import { T } from '@/ui/core';
import { useThemeStore } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';

const THEME_ICON = { system: 'system', light: 'sun', dark: 'moon' } as const;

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
  const tr = useT();
  const router = useRouter();
  const pref = useThemeStore((s) => s.pref);
  const cycle = useThemeStore((s) => s.cycle);
  return (
    <Screen
      header={
        <BackHeader
          onBack={
            onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/(guest)')))
          }
          right={<IconButton icon={THEME_ICON[pref]} label={tr.theme[pref]} onPress={cycle} />}
        />
      }
    >
      <View style={styles.body}>
        <RingMark size={48} />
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
  body: { gap: space.xl, paddingTop: space.sm, maxWidth: 480, width: '100%', alignSelf: 'center' },
});
