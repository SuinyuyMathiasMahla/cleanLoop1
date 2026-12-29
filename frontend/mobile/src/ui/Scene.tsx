import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/theme';
import { brand } from '@/theme/tokens';

export type SceneName = 'city' | 'clean' | 'reports';

/**
 * The pictures behind the empty states, drawn in the theme's own shades so they weigh
 * nothing to load and follow light and dark. Purely decorative: the words carry the meaning.
 */
export function Scene({ name, height = 168 }: { name: SceneName; height?: number }) {
  const c = useTheme();
  return (
    <View
      style={[styles.frame, { height, backgroundColor: c.surface2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Svg width="100%" height="100%" viewBox="0 0 340 168" preserveAspectRatio="xMidYMax meet">
        {name === 'reports' ? <Reports /> : <City clean={name === 'clean'} />}
      </Svg>
    </View>
  );
}

/** A quarter of the four-step ring, on a circle of radius `r` round (x, y). */
function quarter(i: number, x: number, y: number, r: number) {
  const gap = 0.2;
  const at = (a: number) => `${x + r * Math.sin(a)} ${y - r * Math.cos(a)}`;
  return `M${at((i * Math.PI) / 2 + gap)} A${r} ${r} 0 0 1 ${at(((i + 1) * Math.PI) / 2 - gap)}`;
}

/** Buea under Mount Cameroon. The four-step ring is the sun: unlit, or full when all is clean. */
function City({ clean }: { clean: boolean }) {
  const c = useTheme();
  const dark = c.scheme === 'dark';
  const far = dark ? '#24382B' : '#CBD6C6';
  const near = dark ? '#4F6255' : brand.sage;
  const wall = dark ? '#111A14' : brand.white;
  const roof = dark ? brand.sage : brand.forest;
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <Path
          key={i}
          d={quarter(i, 236, 50, 25)}
          fill="none"
          stroke={clean || dark ? near : wall}
          strokeWidth={7}
          strokeLinecap="round"
        />
      ))}
      {clean ? (
        <Path
          d="M226 50l7 7l13-14"
          fill="none"
          stroke={roof}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      <Path
        d="M-400 168V150L-60 128C10 112 60 58 100 40c14-6 22 2 34 6c50 18 90 64 160 78L740 150V168Z"
        fill={far}
      />
      <Path d="M-400 168V140C-120 132 20 118 110 122S280 142 740 134V168Z" fill={near} />
      <House x={62} y={112} wall={wall} roof={roof} />
      <House x={112} y={104} wall={wall} roof={roof} wide />
      <House x={236} y={114} wall={wall} roof={roof} />
      <Palm x={206} y={142} colour={roof} />
      {clean ? null : (
        <G>
          <Rect x={182} y={129} width={15} height={17} rx={3} fill={roof} />
          <Rect x={179} y={124} width={21} height={5} rx={2.5} fill={roof} />
        </G>
      )}
      <Path d="M-400 168V146H740V168Z" fill={roof} />
      {[-70, -20, 30, 80, 130, 180, 230, 280, 330, 380].map((x) => (
        <Rect key={x} x={x} y={156} width={22} height={3} rx={1.5} fill={near} />
      ))}
    </>
  );
}

function House({
  x,
  y,
  wall,
  roof,
  wide,
}: {
  x: number;
  y: number;
  wall: string;
  roof: string;
  wide?: boolean;
}) {
  const w = wide ? 52 : 38;
  return (
    <G>
      <Rect x={x} y={y + 10} width={w} height={146 - y - 10} fill={wall} />
      <Path
        d={`M${x - 5} ${y + 12}L${x + 5} ${y - 2}H${x + w - 5}L${x + w + 5} ${y + 12}Z`}
        fill={roof}
      />
      <Rect x={x + 7} y={y + 18} width={7} height={8} rx={1.5} fill={roof} />
      <Rect x={x + w - 15} y={y + 18} width={8} height={146 - y - 18} rx={1.5} fill={roof} />
    </G>
  );
}

function Palm({ x, y, colour }: { x: number; y: number; colour: string }) {
  return (
    <G fill="none" stroke={colour} strokeWidth={3.5} strokeLinecap="round">
      <Path d={`M${x} ${y + 4}C${x + 1} ${y - 14} ${x + 4} ${y - 26} ${x + 7} ${y - 38}`} />
      <Path d={`M${x + 7} ${y - 38}c-6-6-14-5-18 2`} />
      <Path d={`M${x + 7} ${y - 38}c-2-8-9-12-15-10`} />
      <Path d={`M${x + 7} ${y - 38}c3-8 11-10 16-6`} />
      <Path d={`M${x + 7} ${y - 38}c7-3 14 1 16 8`} />
    </G>
  );
}

/** Three blank report cards, the first one waiting for its photo. */
function Reports() {
  const c = useTheme();
  const dark = c.scheme === 'dark';
  const back = dark ? '#24382B' : '#CBD6C6';
  const card = dark ? '#111A14' : brand.white;
  const ink = dark ? brand.sage : brand.forest;
  return (
    <>
      <G transform="rotate(-9 110 168)">
        <Rect x={62} y={46} width={92} height={118} rx={18} fill={back} />
      </G>
      <G transform="rotate(9 230 168)">
        <Rect x={186} y={46} width={92} height={118} rx={18} fill={back} />
      </G>
      <Rect x={112} y={22} width={116} height={134} rx={22} fill={card} />
      <Rect x={122} y={32} width={96} height={74} rx={14} fill={back} />
      <Path
        d="M155 60h6l3-5h12l3 5h6a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4h-30a4 4 0 0 1-4-4v-18a4 4 0 0 1 4-4Z"
        fill={ink}
      />
      <Circle cx={170} cy={72} r={6.5} fill={back} />
      <Rect x={122} y={116} width={58} height={8} rx={4} fill={back} />
      {[0, 1, 2, 3].map((i) => (
        <Rect
          key={i}
          x={122 + i * 25}
          y={134}
          width={21}
          height={8}
          rx={4}
          fill={i === 0 ? c.barNow : back}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 18, overflow: 'hidden' },
});
