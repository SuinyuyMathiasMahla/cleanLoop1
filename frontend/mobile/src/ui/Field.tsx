import React, { forwardRef, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { Icon, IconName, T, haptic, useReducedMotion } from './core';
import { useTheme } from '@/theme/theme';
import { font, radius } from '@/theme/tokens';
import { useT } from '@/i18n';

/**
 * Outlined field whose label floats into the outline on focus. The error shows after the
 * person leaves the field (or after a failed submit) and clears as soon as the value is right.
 */
export const Field = forwardRef<
  TextInput,
  Omit<TextInputProps, 'style'> & {
    label: string;
    error?: string;
    help?: string;
    showError?: boolean;
    icon?: IconName;
    secure?: boolean;
  }
>(function Field(
  { label, error, help, showError, icon, secure, value, onFocus, onBlur, multiline, ...rest },
  ref,
) {
  const c = useTheme();
  const tr = useT();
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const [hidden, setHidden] = useState(!!secure);
  const up = useRef(new Animated.Value(value ? 1 : 0)).current;
  const floated = focused || !!value;

  useEffect(() => {
    if (reduced) up.setValue(floated ? 1 : 0);
    else
      Animated.timing(up, {
        toValue: floated ? 1 : 0,
        duration: 160,
        useNativeDriver: false,
      }).start();
  }, [floated, reduced, up]);

  const shown = !!error && (touched || !!showError);
  const border = shown ? c.ink : focused ? c.primary : c.line;

  return (
    <View style={{ gap: 6 }}>
      <View
        style={[
          styles.box,
          multiline && { minHeight: 110, alignItems: 'flex-start' },
          { borderColor: border, borderWidth: focused || shown ? 2 : 1.5, backgroundColor: c.bg },
        ]}
      >
        {icon ? <Icon name={icon} size={22} color={focused ? c.ink : c.muted} /> : null}
        <View style={{ flex: 1, alignSelf: 'stretch', justifyContent: 'center' }}>
          <Animated.Text
            pointerEvents="none"
            numberOfLines={1}
            style={[
              styles.label,
              {
                color: shown ? c.ink : focused ? c.primary : c.muted,
                backgroundColor: c.bg,
                top: up.interpolate({
                  inputRange: [0, 1],
                  outputRange: [multiline ? 16 : 17, -10],
                }),
                fontSize: up.interpolate({ inputRange: [0, 1], outputRange: [16, 12] }),
              },
            ]}
          >
            {label}
          </Animated.Text>
          <TextInput
            ref={ref}
            {...rest}
            value={value}
            multiline={multiline}
            secureTextEntry={hidden}
            placeholder={focused ? rest.placeholder : undefined}
            placeholderTextColor={c.muted}
            accessibilityLabel={label}
            accessibilityHint={shown ? error : help}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              setTouched(true);
              onBlur?.(e);
            }}
            style={[
              styles.input,
              { color: c.ink },
              multiline && { textAlignVertical: 'top', paddingTop: 16, minHeight: 100 },
              Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            ]}
          />
        </View>
        {secure ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? tr.auth.show : tr.auth.hide}
            hitSlop={10}
          >
            <Icon name={hidden ? 'eye' : 'eyeOff'} size={22} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
      {shown ? (
        <View style={styles.msg} accessibilityLiveRegion="polite">
          <Icon name="danger" size={16} color={c.ink} />
          <T v="caption" style={{ flex: 1 }}>
            {error}
          </T>
        </View>
      ) : help ? (
        <T v="caption" muted style={{ marginLeft: 4 }}>
          {help}
        </T>
      ) : null}
    </View>
  );
});

/** Shake a form on a failed submit, with an error haptic. */
export function useShake() {
  const x = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const shake = () => {
    haptic('error');
    if (reduced) return;
    Animated.sequence(
      [10, -10, 7, -7, 3, 0].map((v) =>
        Animated.timing(x, { toValue: v, duration: 55, useNativeDriver: Platform.OS !== 'web' }),
      ),
    ).start();
  };
  return { style: { transform: [{ translateX: x }] }, shake };
}

const styles = StyleSheet.create({
  box: {
    minHeight: 56,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  label: { position: 'absolute', left: -4, paddingHorizontal: 4, fontFamily: font.medium },
  input: { fontFamily: font.regular, fontSize: 16, minHeight: 52, paddingVertical: 0 },
  msg: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 4 },
});
