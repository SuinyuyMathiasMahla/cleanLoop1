import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Icon, IconName, Press, T, Tip, haptic, useReducedMotion } from './core';
import { useTheme } from '@/theme/theme';
import { brand, radius } from '@/theme/tokens';

type Variant = 'primary' | 'tonal' | 'light' | 'outline' | 'glass';

/**
 * PayPal-style pill button. `state` drives the loader-to-check morph on success.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  state = 'idle',
  disabled,
  full,
  small,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: IconName;
  state?: 'idle' | 'loading' | 'done';
  disabled?: boolean;
  full?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (state !== 'done') return;
    haptic('success');
    if (reduced) return;
    pop.setValue(0.6);
    Animated.spring(pop, {
      toValue: 1,
      useNativeDriver: false,
      damping: 9,
      stiffness: 240,
    }).start();
  }, [state, reduced, pop]);

  const bg = {
    primary: c.primary,
    tonal: c.tonal,
    light: brand.white,
    outline: 'transparent',
    glass: 'rgba(255,255,255,0.18)',
  }[variant];
  const fg = {
    primary: c.onPrimary,
    tonal: c.onTonal,
    light: brand.black,
    outline: c.ink,
    glass: brand.white,
  }[variant];

  return (
    <Press
      onPress={state === 'idle' ? onPress : undefined}
      disabled={disabled}
      strength="medium"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, busy: state === 'loading' }}
      style={[
        styles.btn,
        small && styles.small,
        { backgroundColor: bg },
        variant === 'outline' && { borderWidth: 1.5, borderColor: c.line },
        full && { alignSelf: 'stretch' },
        style,
      ]}
    >
      {state === 'loading' ? (
        <ActivityIndicator color={fg} />
      ) : state === 'done' ? (
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Icon name="checkCircleOn" size={26} color={fg} />
        </Animated.View>
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={small ? 18 : 22} color={fg} /> : null}
          <T v="title" color={fg} style={small && { fontSize: 15 }} numberOfLines={1}>
            {label}
          </T>
        </View>
      )}
    </Press>
  );
}

/** Round icon-only button with a styled tooltip on hover and long press. */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'surface',
  size = 44,
  color,
  badge,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  variant?: 'surface' | 'plain' | 'primary' | 'glass' | 'light';
  size?: number;
  color?: string;
  badge?: boolean;
  disabled?: boolean;
}) {
  const c = useTheme();
  const [tip, setTip] = useState(false);
  const bg = {
    surface: c.surface,
    plain: 'transparent',
    primary: c.primary,
    glass: 'rgba(255,255,255,0.18)',
    light: brand.white,
  }[variant];
  const fg =
    color ??
    {
      surface: c.ink,
      plain: c.ink,
      primary: c.onPrimary,
      glass: brand.white,
      light: brand.black,
    }[variant];
  return (
    <View>
      <Press
        onPress={onPress}
        disabled={disabled}
        onHoverIn={() => setTip(true)}
        onHoverOut={() => setTip(false)}
        onLongPress={() => {
          setTip(true);
          setTimeout(() => setTip(false), 1600);
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[
          styles.icon,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        ]}
      >
        <Icon name={icon} size={Math.round(size * 0.5)} color={fg} />
        {badge ? (
          <View style={[styles.dot, { backgroundColor: c.primary, borderColor: c.bg }]} />
        ) : null}
      </Press>
      <Tip label={label} show={tip} />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: radius.pill,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { height: 40, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
});
