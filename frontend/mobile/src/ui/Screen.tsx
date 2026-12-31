import React, { useRef } from 'react';
import {
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { IconButton } from './Button';
import { Press, T } from './core';
import { RingMark, Wordmark } from './Logo';
import { useKeyboardHeight } from './useKeyboardHeight';
import { ThemeButton } from './Switchers';
import { useTheme } from '@/theme/theme';
import { maxContentWidth, space } from '@/theme/tokens';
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

/** Slim header for the main screens: logo, theme switch, avatar. */
export function BrandHeader({
  right,
  onAvatar,
}: {
  right?: React.ReactNode;
  onAvatar?: () => void;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <RingMark size={30} />
        <Wordmark size={23} />
      </View>
      <View style={styles.actions}>
        {right}
        <ThemeButton />
        {onAvatar ? <Avatar onPress={onAvatar} /> : null}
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

/** Room kept under the field being typed in, for its error line. */
const UNDER_FIELD = 36;

/**
 * The page frame: safe areas, a centred column on wide screens, pull to refresh and
 * room for the floating nav. Android no longer shrinks the page for the keyboard, so the
 * frame does, and brings the field being typed in above it.
 */
export function Screen({
  header,
  children,
  scroll = true,
  refreshing,
  onRefresh,
  withNav,
  withBar,
  contentStyle,
  footer,
}: {
  header?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  withNav?: boolean;
  /** Room for the bar above the tabs too, while a task is going on. */
  withBar?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = (withNav ? 112 : 24) + (withBar ? 74 : 0) + insets.bottom;
  const keyboard = useKeyboardHeight(insets.bottom);
  const scroller = useRef<ScrollView>(null);
  const scrolled = useRef(0);

  function showField() {
    // Never in a browser, which does this itself and cannot tell which field it is
    if (!keyboard) return;
    const field = TextInput.State.currentlyFocusedInput();
    const page = scroller.current;
    if (!field || !page) return;
    page.getNativeScrollRef()?.measureInWindow((_x, top, _w, height) => {
      field.measureInWindow((_fx, y, _fw, tall) => {
        const over = y + tall + UNDER_FIELD - (top + height);
        const move = over > 0 ? Math.min(over, y - top) : 0;
        if (move > 0) page.scrollTo({ y: scrolled.current + move, animated: true });
      });
    });
  }

  const body = <View style={[styles.column, contentStyle]}>{children}</View>;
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
      {header ? <View style={[styles.column, styles.headerWrap]}>{header}</View> : null}
      {scroll ? (
        <ScrollView
          ref={scroller}
          onLayout={showField}
          onScroll={(e) => {
            scrolled.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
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
