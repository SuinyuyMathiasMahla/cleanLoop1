import React from 'react';
import { RefreshControl, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RingMark, Wordmark } from './Logo';
import { useGrid } from './grid';
import { PaletteProvider, usePageTheme } from '@/theme/theme';
import { brand, field as fieldPalette, radius, space } from '@/theme/tokens';

/**
 * A page led by a forest field that runs to the edges of the screen. The field holds the one
 * thing the page is about and its one main action; everything else stands on the canvas below,
 * on the same margins. The bar with the logo stays while the page scrolls.
 */
export function FieldPage({
  actions,
  shortBrand,
  field,
  children,
  refreshing,
  onRefresh,
  withNav,
}: {
  actions: React.ReactNode;
  /** Only the ring, where the actions leave no room for the name. */
  shortBrand?: boolean;
  field: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  withNav?: boolean;
}) {
  const c = usePageTheme();
  const insets = useSafeAreaInsets();
  const { gutter, width } = useGrid();
  const column = { width: width + gutter * 2, paddingHorizontal: gutter };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar barStyle="light-content" backgroundColor={fieldPalette.bg} />
      <PaletteProvider value={fieldPalette}>
        <View style={[styles.bar, { paddingTop: insets.top }]}>
          <View style={[styles.column, styles.header, column]}>
            <View style={styles.side}>
              <RingMark size={30} color={brand.white} accent={brand.sage} />
              {shortBrand ? null : <Wordmark size={23} />}
            </View>
            <View style={styles.side}>{actions}</View>
          </View>
        </View>
      </PaletteProvider>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingBottom: (withNav ? 112 : 40) + insets.bottom }}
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
        <PaletteProvider value={fieldPalette}>
          <View style={styles.field}>
            <View style={[styles.column, column]}>{field}</View>
          </View>
        </PaletteProvider>
        <View style={[styles.column, styles.canvas, column]}>{children}</View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: fieldPalette.bg, zIndex: 10 },
  column: { alignSelf: 'center' },
  header: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  field: {
    paddingTop: space.md,
    paddingBottom: space.xxl,
    backgroundColor: fieldPalette.bg,
    borderBottomLeftRadius: radius.hero,
    borderBottomRightRadius: radius.hero,
  },
  canvas: { paddingTop: space.xxl, gap: 40 },
});
