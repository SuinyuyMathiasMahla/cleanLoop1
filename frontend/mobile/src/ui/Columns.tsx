import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useGrid } from './grid';
import { space } from '@/theme/tokens';

/** Cards on equal columns, as many as fit unless told; those in one row share its height. */
export function Cells({ children, columns }: { children: React.ReactNode; columns?: number }) {
  const { width, gap, rows } = useGrid();
  const n = columns ?? rows;
  const cell = { width: Math.floor((width - gap * (n - 1)) / n) };
  return (
    <View style={[styles.cells, { gap }]}>
      {React.Children.toArray(children).map((child, i) => (
        <View key={i} style={cell}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** What a field says, with its picture next to it, or under it on a narrow screen. */
export function WithPicture({
  picture,
  children,
}: {
  /** Drawn at the width it gets. */
  picture?: (width: number) => React.ReactNode;
  children: React.ReactNode;
}) {
  const { width, beside } = useGrid();
  if (!beside || !picture) {
    return (
      <View style={{ gap: space.xl }}>
        {children}
        {picture?.(width)}
      </View>
    );
  }
  const side = Math.min(480, Math.round(width * 0.42));
  return (
    <View style={styles.beside}>
      <View style={{ flex: 1 }}>{children}</View>
      <View style={{ width: side }}>{picture(side)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  cells: { flexDirection: 'row', flexWrap: 'wrap' },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 40 },
});
