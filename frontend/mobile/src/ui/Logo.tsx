import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { T } from './core';
import { useTheme } from '@/theme/theme';
import { brand, font } from '@/theme/tokens';

const pol = (r: number, a: number) =>
  [24 + r * Math.cos((a * Math.PI) / 180), 24 + r * Math.sin((a * Math.PI) / 180)]
    .map((v) => v.toFixed(2))
    .join(' ');

const ARCS: [number, number][] = [
  [-66, -24],
  [24, 66],
  [114, 156],
  [204, 246],
];

/** Logo B: the four-step ring, one pill lit. `lit` can animate the splash. */
export function RingMark({
  size = 32,
  lit = 0,
  color,
  accent,
}: {
  size?: number;
  lit?: number;
  color?: string;
  accent?: string;
}) {
  const c = useTheme();
  const fg = color ?? (c.scheme === 'dark' ? brand.sage : brand.forest);
  const hi = accent ?? (c.scheme === 'dark' ? brand.white : brand.sage);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        {ARCS.map(([a, b], i) => (
          <Path
            key={i}
            d={`M${pol(11.5, a - 4)} A11.5 11.5 0 0 1 ${pol(11.5, b + 4)}`}
            fill="none"
            stroke={i === lit ? hi : fg}
            strokeWidth={7}
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  );
}

/** "cleanloop" with the linked double-o. */
export function Wordmark({ size = 24, color }: { size?: number; color?: string }) {
  const c = useTheme();
  const ink = color ?? c.ink;
  return (
    <View style={styles.word} accessibilityRole="header" accessibilityLabel="cleanloop">
      <T
        style={{
          fontFamily: font.medium,
          fontSize: size,
          lineHeight: size * 1.1,
          letterSpacing: -size * 0.035,
          color: ink,
        }}
      >
        clean
      </T>
      <T
        style={{
          fontFamily: font.heavy,
          fontSize: size,
          lineHeight: size * 1.1,
          letterSpacing: -size * 0.035,
          color: ink,
        }}
      >
        l
      </T>
      <Svg
        width={size * 1.1}
        height={size * 0.6}
        viewBox="0 0 30 16"
        style={{ marginBottom: size * 0.04 }}
      >
        <Circle cx={10.2} cy={8} r={6.3} fill="none" stroke={ink} strokeWidth={3} />
        <Circle cx={19.8} cy={8} r={6.3} fill="none" stroke={ink} strokeWidth={3} />
      </Svg>
      <T
        style={{
          fontFamily: font.heavy,
          fontSize: size,
          lineHeight: size * 1.1,
          letterSpacing: -size * 0.035,
          color: ink,
        }}
      >
        p
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  word: { flexDirection: 'row', alignItems: 'flex-end' },
});
