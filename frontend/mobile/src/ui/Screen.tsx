import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { IconButton } from './Button';
import { Press, T } from './core';
import { RingMark, Wordmark } from './Logo';
import { useTheme, useThemeStore } from '@/theme/theme';
import { maxContentWidth, space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { initialsOf } from '@/utils/format';

const THEME_ICON = { system: 'system', light: 'sun', dark: 'moon' } as const;

/** Slim header for the main screens: logo, theme switch, avatar. */
export function BrandHeader({
  right,
  onAvatar,
}: {
  right?: React.ReactNode;
  onAvatar?: () => void;
}) {
  const c = useTheme();
  const tr = useT();
  const pref = useThemeStore((s) => s.pref);
  const cycle = useThemeStore((s) => s.cycle);
  const user = useAuthStore((s) => s.user);
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <RingMark size={30} />
        <Wordmark size={23} />
      </View>
      <View style={styles.actions}>
        {right}
        <IconButton icon={THEME_ICON[pref]} label={tr.theme[pref]} onPress={cycle} />
        {user && onAvatar ? (
          <Press
            onPress={onAvatar}
            accessibilityRole="button"
            accessibilityLabel={tr.common.profile}
            style={[styles.avatar, { backgroundColor: c.avatar }]}
          >
            <T v="title" color={c.onAvatar}>
              {initialsOf(user.name)}
            </T>
          </Press>
        ) : null}
      </View>
    </View>
  );
}

/** Slim header for single-task screens: back chevron and a title. */
export function BackHeader({
  title,
  right,
  onBack,
}: {
  title?: string;
  right?: React.ReactNode;
  onBack?: () => void;
}) {
  const router = useRouter();
  const tr = useT();
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <IconButton
          icon="chevronLeft"
          label={tr.common.back}
          variant="plain"
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
        />
        {title ? (
          <T v="title" numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </T>
        ) : null}
      </View>
      <View style={styles.actions}>{right}</View>
    </View>
  );
}

/**
 * The page frame: safe areas, a centred column on wide screens, pull to refresh and
 * room for the floating nav.
 */
export function Screen({
  header,
  children,
  scroll = true,
  refreshing,
  onRefresh,
  withNav,
  contentStyle,
  footer,
}: {
  header?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  withNav?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = (withNav ? 112 : 24) + insets.bottom;
  const body = <View style={[styles.column, contentStyle]}>{children}</View>;
  return (
    <View style={[styles.root, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar
        barStyle={c.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={c.bg}
      />
      {header ? <View style={[styles.column, styles.headerWrap]}>{header}</View> : null}
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: bottom, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={!!refreshing}
                onRefresh={onRefresh}
                tintColor={c.primary}
                colors={[c.primary]}
              />
            ) : undefined
          }
        >
          {body}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingBottom: bottom }}>{body}</View>
      )}
      {footer ? (
        <View style={[styles.column, { paddingBottom: insets.bottom + space.lg }]}>{footer}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  column: {
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
  },
  headerWrap: { zIndex: 10 },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
