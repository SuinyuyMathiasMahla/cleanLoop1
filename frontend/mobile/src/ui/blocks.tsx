import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardHeight } from './useKeyboardHeight';
import { Icon, IconName, Press, T, useReducedMotion } from './core';
import { Button } from './Button';
import { useGrid } from './grid';
import { RingMark } from './Logo';
import { Scene, SceneName } from './Scene';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/theme';
import { brand, font, maxContentWidth, motion, radius, space } from '@/theme/tokens';
import { useT } from '@/i18n';

// ---------- Card ----------

export function Card({
  children,
  style,
  onPress,
  tone = 'surface',
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tone?: 'surface' | 'hero' | 'plain';
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const bg = { surface: c.surface, hero: c.hero, plain: 'transparent' }[tone];
  const s = [
    styles.card,
    { backgroundColor: bg },
    tone === 'plain' && { borderWidth: 1, borderColor: c.line },
    style,
  ];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <Press
      onPress={onPress}
      style={s}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Press>
  );
}

// ---------- Section heading ----------

export function SectionHead({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const c = useTheme();
  return (
    <View style={styles.sectionHead}>
      <T v="h2" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </T>
      {action && onAction ? (
        <Press onPress={onAction} accessibilityRole="link" style={styles.link}>
          <T v="label" style={{ textDecorationLine: 'underline', color: c.ink }}>
            {action}
          </T>
        </Press>
      ) : null}
    </View>
  );
}

// ---------- Four-step tracker ----------

const STEP: Record<string, number> = { pending: 0, assigned: 1, in_progress: 2, resolved: 3 };
export const stepOf = (status?: string) => STEP[status ?? 'pending'] ?? 0;

/** The report's four steps, or any other short flow with `count` and `at` (0-based). */
export function StepBar({
  status,
  thin,
  count = 4,
  at,
}: {
  status?: string;
  thin?: boolean;
  count?: number;
  at?: number;
}) {
  const c = useTheme();
  const s = at ?? stepOf(status);
  const all = s === count - 1 && at === undefined;
  return (
    <View
      style={styles.bar}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: count }, (_, i) => i).map((i) => (
        <View
          key={i}
          style={[
            styles.seg,
            thin && { height: 5 },
            { backgroundColor: all ? c.barNow : i < s ? c.barDone : i === s ? c.barNow : c.barOff },
          ]}
        />
      ))}
    </View>
  );
}

/** The same four steps as a ring around a photo, for places too small for the bar. */
export function StepRing({
  status,
  size = 72,
  children,
}: {
  status?: string;
  size?: number;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const s = stepOf(status);
  const stroke = 4;
  const r = (size - stroke) / 2;
  const gap = 0.16; // radians left open between two steps, round caps included
  const point = (angle: number) =>
    `${size / 2 + r * Math.sin(angle)} ${size / 2 - r * Math.cos(angle)}`;
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {[0, 1, 2, 3].map((i) => (
          <Path
            key={i}
            d={`M ${point((i * Math.PI) / 2 + gap)} A ${r} ${r} 0 0 1 ${point(((i + 1) * Math.PI) / 2 - gap)}`}
            stroke={s === 3 || i === s ? c.barNow : i < s ? c.barDone : c.barOff}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
          />
        ))}
      </Svg>
      {children}
    </View>
  );
}

/** The full tracker: bar plus "Step 3 of 4" and the next step, like a payment plan. */
export function Tracker({ status }: { status?: string }) {
  const tr = useT();
  const s = stepOf(status);
  return (
    <View
      accessible
      accessibilityLabel={`${tr.status.sentence[status ?? 'pending']}, ${tr.status.step(s + 1)}`}
    >
      <StepBar status={status} />
      <View style={styles.trackMeta}>
        <T v="small" muted>
          {s === 3 ? tr.status.done : tr.status.step(s + 1)}
        </T>
        {s < 3 ? (
          <T v="small" muted>
            {tr.status.next}{' '}
            <T v="small" style={{ fontFamily: font.semibold }}>
              {tr.status.steps[s + 1]}
            </T>
          </T>
        ) : null}
      </View>
    </View>
  );
}

// ---------- Before and after pair ----------

/** The two photos of a cleanup side by side; when one is missing the other takes the width. */
export function BeforeAfter({
  before,
  after,
  height = 160,
  style,
}: {
  before?: string;
  after?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const tr = useT();
  return (
    <View style={[styles.pair, { height, backgroundColor: c.surface2 }, style]}>
      {before ? (
        <View style={styles.pairImg}>
          <Image source={{ uri: before }} style={{ flex: 1 }} accessibilityLabel={tr.home.before} />
          <View style={[styles.tag, { left: 10, backgroundColor: brand.white }]}>
            <T v="caption" color={brand.black}>
              {tr.home.before}
            </T>
          </View>
        </View>
      ) : null}
      {after ? (
        <View style={styles.pairImg}>
          <Image source={{ uri: after }} style={{ flex: 1 }} accessibilityLabel={tr.home.after} />
          <View style={[styles.tag, { right: 10, backgroundColor: brand.sage }]}>
            <T v="caption" color={brand.black}>
              {tr.home.after}
            </T>
          </View>
        </View>
      ) : null}
    </View>
  );
}

// ---------- Photos of a report ----------

/** One photo at full width, or several to swipe through, the next one always in sight. */
export function PhotoRow({
  uris,
  label,
  height = 220,
  within,
}: {
  uris: string[];
  label: string;
  height?: number;
  /** The width of the part of the page it sits in; without it, the row runs to the screen's edges. */
  within?: number;
}) {
  const c = useTheme();
  const { width, gutter } = useGrid();
  const look = { height, borderRadius: radius.card, backgroundColor: c.surface2 };
  if (!uris.length) return null;
  if (uris.length === 1) {
    return (
      <Image source={{ uri: uris[0] }} style={[look, styles.wide]} accessibilityLabel={label} />
    );
  }
  const item = Math.min(420, Math.round((within ?? width) * 0.84));
  const edge = within ? 0 : gutter;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={item + PHOTO_GAP}
      decelerationRate="fast"
      style={{ marginHorizontal: -edge }}
      contentContainerStyle={{ gap: PHOTO_GAP, paddingHorizontal: edge }}
    >
      {uris.map((uri, i) => (
        <View key={uri}>
          <Image
            source={{ uri }}
            style={[look, { width: item }]}
            accessibilityLabel={`${label}, ${i + 1}/${uris.length}`}
          />
          <View style={[styles.tag, styles.count]}>
            <T v="caption" color={brand.black}>
              {i + 1}/{uris.length}
            </T>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const PHOTO_GAP = 8;

// ---------- Empty and message states ----------

/**
 * What a list, search or screen says when it has nothing to show. A whole empty screen or
 * section gets a `scene`; a filter with no match gets the short form with an icon.
 */
export function Empty({
  title,
  body,
  action,
  onAction,
  actionIcon,
  secondary,
  icon,
  scene,
  beside,
}: {
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
  actionIcon?: IconName;
  secondary?: { label: string; onPress: () => void };
  icon?: IconName;
  scene?: SceneName;
  /** The scene next to the words, where there is the width for both. */
  beside?: boolean;
}) {
  const c = useTheme();
  const wide = !!beside;
  // With room beside, the buttons are as wide as their words; in a narrow card they fill it
  const actions =
    (action && onAction) || secondary ? (
      <View style={[{ gap: space.sm, marginTop: space.lg }, wide && styles.emptyActions]}>
        {action && onAction ? (
          <Button label={action} icon={actionIcon} onPress={onAction} full={!wide} />
        ) : null}
        {secondary ? (
          <Button
            label={secondary.label}
            onPress={secondary.onPress}
            variant="tonal"
            full={!wide}
          />
        ) : null}
      </View>
    ) : null;
  return (
    <Card style={scene ? styles.emptyScene : undefined}>
      {scene && wide ? (
        <View style={styles.emptyBeside}>
          <View style={{ width: '40%' }}>
            <Scene name={scene} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <T v="h2" accessibilityRole="header">
              {title}
            </T>
            {body ? (
              <T v="body" muted style={{ maxWidth: 400 }}>
                {body}
              </T>
            ) : null}
            {actions}
          </View>
        </View>
      ) : scene ? (
        <>
          <Scene name={scene} />
          <View style={styles.emptyWords}>
            <T v="h2" center accessibilityRole="header">
              {title}
            </T>
            {body ? (
              <T v="body" muted center style={{ maxWidth: 400 }}>
                {body}
              </T>
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.emptyRow}>
          {icon ? (
            <View style={[styles.emptyIcon, { backgroundColor: c.surface2 }]}>
              <Icon name={icon} size={26} />
            </View>
          ) : (
            <RingMark size={52} />
          )}
          <View style={{ flex: 1 }}>
            <T v="title" accessibilityRole="header">
              {title}
            </T>
            {body ? (
              <T v="small" muted style={{ marginTop: 4 }}>
                {body}
              </T>
            ) : null}
            {wide ? actions : null}
          </View>
        </View>
      )}
      {wide ? null : actions}
    </Card>
  );
}

export function Banner({
  text,
  icon = 'info',
  onPress,
}: {
  text: string;
  icon?: IconName;
  onPress?: () => void;
}) {
  const c = useTheme();
  const inner = (
    <>
      <Icon name={icon} size={20} color={c.ink} />
      <T v="small" style={{ flex: 1 }}>
        {text}
      </T>
    </>
  );
  return onPress ? (
    <Press
      onPress={onPress}
      style={[styles.banner, { backgroundColor: c.tonal }]}
      accessibilityRole="button"
    >
      {inner}
    </Press>
  ) : (
    <View style={[styles.banner, { backgroundColor: c.tonal }]} accessibilityRole="alert">
      {inner}
    </View>
  );
}

export function Skeleton({
  height = 20,
  width = '100%',
  r = radius.md,
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  r?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, reduced]);
  return (
    <Animated.View
      style={[{ height, width, borderRadius: r, backgroundColor: c.surface2, opacity: o }, style]}
    />
  );
}

// ---------- Lists ----------

/** A short list of settings or facts: a small heading, then each row as its own card. */
export function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  const c = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ gap: space.sm }}>
      {title ? (
        <T v="overline" muted style={{ marginLeft: 4 }}>
          {title}
        </T>
      ) : null}
      <View style={{ gap: space.sm }}>
        {items.map((child, i) => (
          <View key={i} style={[styles.group, { backgroundColor: c.surface }]}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

export function Row({
  icon,
  label,
  value,
  onPress,
  chevron = true,
  right,
}: {
  icon?: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  right?: React.ReactNode;
}) {
  const c = useTheme();
  const inner = (
    <>
      {icon ? <Icon name={icon} size={22} color={c.muted} /> : null}
      <T v="label" style={{ flex: 1 }} numberOfLines={2}>
        {label}
      </T>
      {value ? (
        <T v="small" muted numberOfLines={1} style={{ maxWidth: '50%' }}>
          {value}
        </T>
      ) : null}
      {right}
      {onPress && chevron ? <Icon name="chevronRight" size={18} color={c.muted} /> : null}
    </>
  );
  return onPress ? (
    <Press
      onPress={onPress}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
    >
      {inner}
    </Press>
  ) : (
    <View style={styles.row}>{inner}</View>
  );
}

/** A list row with an on/off switch; the whole row toggles it. */
export function ToggleRow({
  icon,
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  icon?: IconName;
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const knob = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) knob.setValue(value ? 1 : 0);
    else
      Animated.spring(knob, {
        toValue: value ? 1 : 0,
        useNativeDriver: true,
        ...motion.spring,
      }).start();
  }, [value, reduce, knob]);
  return (
    <Press
      onPress={() => !disabled && onChange(!value)}
      style={[styles.row, disabled && { opacity: 0.5 }]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      // The web build reads ARIA, not accessibilityState, for a switch's state
      aria-checked={value}
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
    >
      {icon ? <Icon name={icon} size={22} color={c.muted} /> : null}
      <View style={{ flex: 1 }}>
        <T v="label" numberOfLines={2}>
          {label}
        </T>
        {hint ? (
          <T v="small" muted numberOfLines={3}>
            {hint}
          </T>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: value ? c.primary : c.line }]}>
        <Animated.View
          style={[
            styles.knob,
            {
              backgroundColor: value ? c.onPrimary : c.bg,
              transform: [
                { translateX: knob.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) },
              ],
            },
          ]}
        />
      </View>
    </Press>
  );
}

// ---------- Segmented switch and filter chips ----------

export function Segmented<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { key: K; label: string; icon?: IconName }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
}) {
  const c = useTheme();
  return (
    <View
      style={[styles.seg2, { backgroundColor: c.surface }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Press
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={[styles.segBtn, on && { backgroundColor: c.primary }]}
          >
            {o.icon ? <Icon name={o.icon} size={18} color={on ? c.onPrimary : c.muted} /> : null}
            <T v="label" color={on ? c.onPrimary : c.muted} numberOfLines={1}>
              {o.label}
            </T>
          </Press>
        );
      })}
    </View>
  );
}

export function Chip({
  label,
  on,
  onPress,
  count,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  count?: number;
}) {
  const c = useTheme();
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      style={[styles.chip, { backgroundColor: on ? c.primary : c.surface }]}
    >
      <T v="label" color={on ? c.onPrimary : c.ink}>
        {label}
      </T>
      {count !== undefined ? (
        <T v="caption" color={on ? c.onPrimary : c.muted}>
          {count}
        </T>
      ) : null}
    </Press>
  );
}

// ---------- Bottom sheet ----------

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight(insets.bottom);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, paddingBottom: keyboard }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
          onPress={onClose}
          accessibilityLabel={tr.common.close}
        />
        <View style={{ flex: 1 }} pointerEvents="box-none" />
        <View
          style={[styles.sheet, { backgroundColor: c.bg, paddingBottom: insets.bottom + space.xl }]}
        >
          <View style={[styles.handle, { backgroundColor: c.line }]} />
          {title ? (
            <T v="h2" style={{ marginBottom: space.lg }}>
              {title}
            </T>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 18 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space.sm,
    gap: 12,
  },
  link: { paddingVertical: 6, paddingHorizontal: 2, borderRadius: 8 },
  bar: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 8, borderRadius: 4 },
  trackMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, gap: 8 },
  pair: { flexDirection: 'row', gap: 3, borderRadius: radius.card, overflow: 'hidden' },
  pairImg: { flex: 1, height: '100%' },
  tag: {
    position: 'absolute',
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  wide: { width: '100%' },
  count: { right: 10, backgroundColor: brand.white },
  emptyScene: { padding: 12 },
  emptyBeside: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap' },
  emptyWords: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 18,
    paddingBottom: 8,
    paddingHorizontal: 8,
  },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
  },
  group: { borderRadius: 20, overflow: 'hidden' },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  seg2: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, gap: 4 },
  track: { width: 52, height: 32, borderRadius: 16, padding: 4, justifyContent: 'center' },
  knob: { width: 24, height: 24, borderRadius: 12 },
  segBtn: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: space.xl,
    paddingTop: 10,
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
  },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
});
