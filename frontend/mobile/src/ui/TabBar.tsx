import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName, Press, T } from './core';
import { useTheme } from '@/theme/theme';
import { font, radius } from '@/theme/tokens';

export interface TabSpec {
  name: string;
  label: string;
  icon: IconName;
  iconOn: IconName;
  badge?: number;
}

/**
 * PayPal-style floating pill: icon over label, the selected tab in a soft circle, and a
 * separate round key for the main action (reporting, or capturing evidence).
 */
export function FloatingTabBar({
  state,
  navigation,
  tabs,
  action,
  badgeLabel,
  above,
}: {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation: {
    emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean;
    };
    navigate: (name: string) => void;
  };
  tabs: TabSpec[];
  action?: { label: string; icon: IconName; onPress: () => void };
  badgeLabel?: (n: number) => string;
  /** A slim bar over the tabs for what is going on right now, hidden on the first tab. */
  above?: React.ReactNode;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  // Pushed screens (profile, task detail) hide the bar.
  if (!tabs.some((tab) => tab.name === current)) return null;
  return (
    <View pointerEvents="box-none" style={[styles.outer, { bottom: insets.bottom + 14 }]}>
      {current === tabs[0].name ? null : above}
      <View pointerEvents="box-none" style={styles.wrap}>
        <View
          style={[styles.pill, { backgroundColor: c.nav, shadowColor: c.shadow }]}
          accessibilityRole="tablist"
        >
          {tabs.map((tab) => {
            const on = tab.name === current;
            return (
              <Press
                key={tab.name}
                onPress={() => {
                  const route = state.routes.find((r) => r.name === tab.name);
                  const e = navigation.emit({
                    type: 'tabPress',
                    target: route?.key ?? '',
                    canPreventDefault: true,
                  });
                  if (!on && !e.defaultPrevented) navigation.navigate(tab.name);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={
                  tab.badge ? `${tab.label}, ${badgeLabel?.(tab.badge) ?? tab.badge}` : tab.label
                }
                style={[styles.tab, on && { backgroundColor: c.navSelected }]}
              >
                <Icon name={on ? tab.iconOn : tab.icon} size={24} color={on ? c.ink : c.muted} />
                <T
                  v="caption"
                  color={on ? c.ink : c.muted}
                  numberOfLines={1}
                  style={{ fontFamily: font.semibold }}
                >
                  {tab.label}
                </T>
                {tab.badge ? (
                  <View style={[styles.badge, { backgroundColor: c.primary }]}>
                    <T
                      v="caption"
                      color={c.onPrimary}
                      style={{ fontSize: 11, lineHeight: 14, fontFamily: font.bold }}
                    >
                      {tab.badge > 9 ? '9+' : tab.badge}
                    </T>
                  </View>
                ) : null}
              </Press>
            );
          })}
        </View>
        {action ? (
          <Press
            onPress={action.onPress}
            strength="medium"
            scaleTo={0.92}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            style={[styles.key, { backgroundColor: c.primary, shadowColor: c.shadow }]}
          >
            <Icon name={action.icon} size={30} color={c.onPrimary} />
          </Press>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { position: 'absolute', left: 0, right: 0, gap: 10, alignItems: 'center' },
  wrap: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  pill: {
    flexDirection: 'row',
    padding: 6,
    gap: 2,
    borderRadius: radius.pill,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 10,
  },
  tab: {
    width: 76,
    height: 58,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  badge: {
    position: 'absolute',
    top: 5,
    left: 42,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  key: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 10,
  },
});
