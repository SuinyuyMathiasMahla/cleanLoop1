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
import { useFieldInView } from './useFieldInView';
import { useGrid } from './grid';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { initialsOf } from '@/utils/format';

/** The person's initials, opening their profile. */
export function Avatar({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  const tr = useT();
  const user = useAuthStore((s) => s.user);
  if (!user) return null;
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tr.common.profile}
      style={[styles.avatar, { backgroundColor: c.avatar }]}
    >
      <T v="title" color={c.onAvatar}>
        {initialsOf(user.name)}
      </T>
    </Press>
  );
}

/** Slim header for single-task screens: back chevron and a title. */
export function BackHeader({
  title,
  brand,
  right,
  onBack,
}: {
  title?: string;
  /** The logo in place of a title. */
  brand?: boolean;
  right?: React.ReactNode;
  onBack?: () => void;
}) {
  const router = useRouter();
  const tr = useT();
  return (
    <View style={styles.header}>
      <View style={[styles.brand, styles.back]}>
        <IconButton
          icon="chevronLeft"
          label={tr.common.back}
          variant="plain"
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
        />
        {brand ? (
          <>
            <RingMark size={30} />
            <Wordmark size={23} />
          </>
        ) : null}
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
 * The page frame: safe areas, the shared margins, pull to refresh, room for the keyboard and
 * a footer that stays in sight.
 */
export function Screen({
  header,
  children,
  scroll = true,
  refreshing,
  onRefresh,
  contentStyle,
  footer,
  within,
}: {
  header?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
  /** The width it has, when the page shares the screen with something else. */
  within?: number;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { gutter, width } = useGrid();
  const column = { width: within ?? width + gutter * 2, paddingHorizontal: gutter };
  const { keyboard, scroll: inView } = useFieldInView(insets.bottom);
  const bottom = 24 + insets.bottom;

  const body = <View style={[styles.column, column, contentStyle]}>{children}</View>;
  return (
    <View
      style={[
        styles.root,
        { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: keyboard },
      ]}
    >
      <StatusBar
        barStyle={c.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={c.bg}
      />
      {header ? <View style={[styles.column, column, styles.headerWrap]}>{header}</View> : null}
      {scroll ? (
        <ScrollView
          {...inView}
          contentContainerStyle={{ paddingBottom: bottom, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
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
        <View style={[styles.column, column, { paddingBottom: insets.bottom + space.lg }]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  column: { alignSelf: 'center' },
  headerWrap: { zIndex: 10 },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  // The arrow itself, not the room around it, lines up with the page's margin
  back: { marginLeft: -10 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
