import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Icon, IconName, Press, T, useReducedMotion } from './core';
import { usePageTheme } from '@/theme/theme';
import { brand, motion, space } from '@/theme/tokens';
import { useT } from '@/i18n';

export interface MenuOption<K extends string> {
  key: K;
  label: string;
  icon?: IconName;
}

const ROW = 48;
const PAD = 6;
const WIDTH = 220;

/**
 * A small dropdown where one option is chosen. `children` draws what opens it, and the menu
 * hangs from its right edge, below it or above it when there is no room below.
 */
export function Menu<K extends string>({
  label,
  value,
  options,
  onChange,
  children,
}: {
  label: string;
  value: K;
  options: MenuOption<K>[];
  onChange: (key: K) => void;
  children: (open: () => void, isOpen: boolean) => React.ReactNode;
}) {
  // A menu opens over the page, not in the part of it that holds its button
  const c = usePageTheme();
  const tr = useT();
  const reduced = useReducedMotion();
  const screen = useWindowDimensions();
  const anchor = useRef<View>(null);
  const [at, setAt] = useState<{ top: number; right: number; above: boolean } | null>(null);
  const show = useRef(new Animated.Value(0)).current;
  const height = options.length * ROW + PAD * 2;

  function open() {
    anchor.current?.measureInWindow((x, y, w, h) => {
      const above = y + h + 8 + height > screen.height - space.lg;
      setAt({
        top: above ? y - 8 - height : y + h + 8,
        // Lined up with the button, but never off either edge of the screen
        right: Math.max(space.lg, Math.min(screen.width - x - w, screen.width - WIDTH - space.lg)),
        above,
      });
    });
  }

  useEffect(() => {
    if (!at) return show.setValue(0);
    if (reduced) return show.setValue(1);
    Animated.spring(show, {
      toValue: 1,
      useNativeDriver: Platform.OS !== 'web',
      ...motion.spring,
    }).start();
  }, [at, reduced, show]);

  return (
    <View ref={anchor} collapsable={false}>
      {children(open, !!at)}
      <Modal visible={!!at} transparent animationType="none" onRequestClose={() => setAt(null)}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setAt(null)}
          accessibilityRole="button"
          accessibilityLabel={tr.common.close}
        />
        {at ? (
          <Animated.View
            accessibilityRole="radiogroup"
            accessibilityLabel={label}
            style={[
              styles.menu,
              {
                top: at.top,
                right: at.right,
                backgroundColor: c.scheme === 'dark' ? c.surface2 : brand.white,
                borderColor: c.line,
                shadowColor: c.shadow,
                transformOrigin: at.above ? 'bottom right' : 'top right',
                opacity: show.interpolate({
                  inputRange: [0, 0.6],
                  outputRange: [0, 1],
                  extrapolate: 'clamp',
                }),
                transform: [
                  { scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
                ],
              },
            ]}
          >
            {options.map((o) => {
              const on = o.key === value;
              return (
                <Press
                  key={o.key}
                  onPress={() => {
                    setAt(null);
                    if (!on) onChange(o.key);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={o.label}
                  style={[styles.option, on && { backgroundColor: c.tonal }]}
                >
                  {o.icon ? <Icon name={o.icon} size={20} color={on ? c.ink : c.muted} /> : null}
                  <T v="label" style={{ flex: 1 }} numberOfLines={1}>
                    {o.label}
                  </T>
                  {on ? <Icon name="check" size={18} color={c.ink} /> : null}
                </Press>
              );
            })}
          </Animated.View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: WIDTH,
    padding: PAD,
    borderRadius: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 10,
  },
  option: {
    height: ROW,
    paddingHorizontal: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
