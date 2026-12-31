import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { ICONS, IconName } from './icons';
import { useTheme } from '@/theme/theme';
import { motion, type as typeScale, TypeVariant } from '@/theme/tokens';

export type { IconName };

// ---------- Icon ----------

export function Icon({
  name,
  size = 24,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const c = useTheme();
  const xml = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${ICONS[name]}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} color={color ?? c.ink} />;
}

// ---------- Text ----------

// Keeps one word from ending up alone on a paragraph's last line; phones break lines themselves
const WHOLE_LINES = Platform.select({ web: { textWrapStyle: 'pretty' } as TextStyle });

export function T({
  v = 'body',
  color,
  style,
  muted,
  center,
  ...rest
}: TextProps & {
  v?: TypeVariant;
  color?: string;
  muted?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const c = useTheme();
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={1.4}
      style={[
        typeScale[v],
        { color: color ?? (muted ? c.muted : c.ink) },
        v === 'overline' && { textTransform: 'uppercase' },
        center && { textAlign: 'center' },
        WHOLE_LINES,
        style,
      ]}
    />
  );
}

// ---------- Reduced motion ----------

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

// ---------- Haptics ----------

export function haptic(strength: 'light' | 'medium' | 'success' | 'error' = 'light') {
  try {
    if (Platform.OS === 'web') {
      const ms = { light: 8, medium: 16, success: 12, error: 40 }[strength];
      (globalThis.navigator as Navigator | undefined)?.vibrate?.(ms);
      return;
    }
    if (strength === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (strength === 'error')
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    else
      Haptics.impactAsync(
        strength === 'medium'
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      );
  } catch {
    // Haptics are a nicety; some devices have none.
  }
}

const OUTER_KEYS = [
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'alignSelf',
  'width',
  'minWidth',
  'maxWidth',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginHorizontal',
  'marginVertical',
  'position',
  'top',
  'left',
  'right',
  'bottom',
  'zIndex',
] as const;

// ---------- Press: spring scale, state layer and haptics on every tappable thing ----------

export type PressProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  strength?: 'light' | 'medium';
  layer?: string;
  scaleTo?: number;
};

export function Press({
  style,
  children,
  strength = 'light',
  layer,
  scaleTo,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: PressProps) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const to = (v: number) =>
    reduced
      ? scale.setValue(1)
      : Animated.spring(scale, {
          toValue: v,
          useNativeDriver: Platform.OS !== 'web',
          ...motion.spring,
        }).start();
  const flat = StyleSheet.flatten(style) ?? {};
  // Layout props place the pressable itself in its parent; the rest style the inner view.
  // Left on the inner view, `flex: 1` would collapse a button's height inside the column.
  const outer: ViewStyle = {};
  const inner: ViewStyle = { ...flat };
  for (const k of OUTER_KEYS) {
    if (k in flat) {
      (outer as Record<string, unknown>)[k] = (flat as Record<string, unknown>)[k];
      delete (inner as Record<string, unknown>)[k];
    }
  }
  if (outer.flex !== undefined || outer.flexGrow !== undefined || outer.alignSelf === 'stretch')
    inner.flexGrow = 1;
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPressIn={(e) => {
        setPressed(true);
        to(scaleTo ?? motion.pressScale);
        haptic(strength);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        to(1);
        onPressOut?.(e);
      }}
      style={[
        outer,
        Platform.OS === 'web' ? ({ cursor: disabled ? 'default' : 'pointer' } as ViewStyle) : null,
      ]}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }, disabled && { opacity: 0.45 }]}>
        {children}
        {(pressed || hovered) && !disabled ? (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: flat.borderRadius ?? 0,
                backgroundColor: layer ?? c.ink,
                opacity: pressed ? 0.1 : 0.05,
              },
            ]}
          />
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

// ---------- Tooltip label for icon-only controls ----------

export function Tip({ label, show }: { label: string; show: boolean }) {
  const c = useTheme();
  if (!show) return null;
  return (
    <View pointerEvents="none" style={[styles.tip, { backgroundColor: c.ink }]}>
      <T v="caption" color={c.bg} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  tip: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    zIndex: 50,
    maxWidth: 240,
  },
});
