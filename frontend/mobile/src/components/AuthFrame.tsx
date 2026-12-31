import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackHeader, Screen } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { LangButton, ThemeButton } from '@/ui/Switchers';
import { RingMark, Wordmark } from '@/ui/Logo';
import { T } from '@/ui/core';
import { useCity } from '@/store/cityStore';
import { space } from '@/theme/tokens';
import { CityPicture } from './CityPicture';

/** From this width up the city's picture stands next to the form. */
const SPLIT = 760;

/**
 * Sign in, sign up and verification. A phone gets the title on the forest field and the form
 * under it; a wide screen gets the person's city down one side and the form on the other.
 */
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
  const city = useCity();
  const { width } = useWindowDimensions();
  const split = width >= SPLIT;
  const header = (
    <BackHeader
      brand={!split}
      onBack={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/(guest)')))}
      right={
        <>
          <LangButton />
          <ThemeButton />
        </>
      }
    />
  );
  const words = (
    <View style={{ gap: 8 }}>
      <T v={split ? 'display' : 'h1'} accessibilityRole="header">
        {title}
      </T>
      {sub ? (
        <T v="body" muted>
          {sub}
        </T>
      ) : null}
    </View>
  );
  if (!split) {
    return (
      <FieldPage header={header} field={words}>
        <View style={styles.form}>{children}</View>
      </FieldPage>
    );
  }
  const side = Math.round(width * 0.44);
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: side }}>
        <CityPicture city={city} />
      </View>
      <View style={{ flex: 1 }}>
        <Screen header={header} within={width - side} contentStyle={{ flexGrow: 1 }}>
          <View style={[styles.form, styles.beside]}>
            <View style={styles.brand}>
              <RingMark size={36} />
              <Wordmark size={27} />
            </View>
            {words}
            {children}
          </View>
        </Screen>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  form: { gap: space.xl, maxWidth: 480, width: '100%', alignSelf: 'center' },
  beside: { maxWidth: 440, flexGrow: 1, justifyContent: 'center' },
});
