import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  ScrollView,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Button, IconButton } from '@/ui/Button';
import { Empty } from '@/ui/blocks';
import { Field } from '@/ui/Field';
import { Icon, Press, T, haptic } from '@/ui/core';
import { RingMark, Wordmark } from '@/ui/Logo';
import { LangButton, ThemeButton } from '@/ui/Switchers';
import { CityPicture } from '@/components/CityPicture';
import { useCityStore } from '@/store/cityStore';
import { useLangStore, useT } from '@/i18n';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { findPosition } from '@/services/location';
import { byDistance, City, cityAt, findAreas } from '@/utils/areas';
import settings from '@/config/cityPicker.json';

type Search =
  | { state: 'idle' | 'looking' | 'denied' | 'failed' }
  | { state: 'done'; latitude: number; longitude: number };

/** From this width, and wider than tall, the question and the cities stand side by side. */
const SIDE_BY_SIDE = 700;
/** From this width up the page has margins all round and stands in the middle of the screen. */
const ROOMY = 520;
/** The least size of a city card, and the most of the screen's height one may take. */
const CARD = { width: 220, height: 108, share: 0.17, roomyShare: 0.24, most: 260 };
/** The most room the question and the cities take together when they stand side by side. */
const BLOCK = { width: 1200, height: 500, share: 0.55, oneRow: 0.76 };
/** The width of a city found when there is no other to show beside it. */
const ALONE = 560;

/**
 * The first screen of a new install: which city the person is in, found from the phone's
 * position when they ask for it, or picked from the list. Later it changes that choice. The
 * question and the city cards grow with the screen up to a limit, and margins take the rest.
 */
export default function CityPage() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const wide = window.width >= SIDE_BY_SIDE && window.width > window.height;
  const roomy = window.width >= ROOMY;
  const cities = useCityStore((s) => s.cities);
  const chosenId = useCityStore((s) => s.cityId);
  const setCity = useCityStore((s) => s.setCity);
  // What it was opened for does not change while the page closes
  const [first] = useState(!chosenId);
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [typed, setTyped] = useState('');
  const [gridWidth, setGridWidth] = useState(0);

  const near = useMemo(
    () => (search.state === 'done' ? byDistance(cities, search) : undefined),
    [cities, search],
  );
  const found = search.state === 'done' ? cityAt(cities, search) : undefined;
  // The city found has the panel to itself
  const others = near
    ? near.map(({ area }) => area).filter((city) => city !== found)
    : findAreas(cities, '');
  const shown = typed.trim() ? findAreas(others, typed) : others;
  const columns = Math.max(1, Math.min(shown.length, Math.floor(gridWidth / CARD.width), 3));
  // In a wide window two cities read better as two tall rows than as two thin columns
  const perRow = wide && shown.length === 2 ? 1 : columns;
  const rows = Array.from({ length: Math.ceil(shown.length / perRow) }, (_, i) =>
    shown.slice(i * perRow, (i + 1) * perRow),
  );

  const full = Math.min(BLOCK.height, Math.round(window.height * BLOCK.share));
  const blockHeight = rows.length > 1 ? full : Math.round(full * BLOCK.oneRow);
  const share = roomy || shown.length === 1 ? CARD.roomyShare : CARD.share;
  const cardHeight = Math.max(CARD.height, Math.min(CARD.most, Math.round(window.height * share)));

  const [title, body] = found
    ? [tr.city.found(found.name), tr.city.body]
    : near
      ? [tr.city.outside, tr.city.outsideBody(near[0].area.name, Math.round(near[0].km))]
      : [
          first ? tr.city.title : tr.city.changeTitle,
          search.state === 'denied' || search.state === 'failed'
            ? tr.city[search.state]
            : tr.city.body,
        ];

  async function locate() {
    setSearch({ state: 'looking' });
    setTyped('');
    const answer = await findPosition(settings.locateSeconds, settings.lastKnownMinutes);
    haptic(typeof answer === 'string' ? 'light' : 'success');
    setSearch(typeof answer === 'string' ? { state: answer } : { state: 'done', ...answer });
  }

  function choose(city: City) {
    setCity(city.id);
    if (!first && router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[
        styles.page,
        roomy && styles.pageRoomy,
        {
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + space.md,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <StatusBar
        barStyle={c.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={c.bg}
      />
      <View style={[styles.block, wide && styles.blockWide, wide && { minHeight: blockHeight }]}>
        <View
          style={[
            styles.panel,
            roomy && { padding: space.xl },
            wide && others.length > 0 && styles.panelWide,
            !others.length && [styles.panelAlone, { minHeight: blockHeight }],
          ]}
        >
          {found ? <CityPicture city={found} shade={0.55} /> : null}
          <View style={styles.header}>
            {first ? (
              <View style={styles.side}>
                <RingMark size={30} color={brand.white} accent={brand.sage} />
                <Wordmark size={23} color={brand.white} />
              </View>
            ) : (
              <IconButton
                icon="chevronLeft"
                label={tr.common.back}
                variant="glass"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              />
            )}
            <View style={styles.side}>
              <LangButton variant="glass" />
              <ThemeButton variant="glass" />
            </View>
          </View>
          <View style={{ gap: space.md }}>
            <View style={{ gap: space.xs }} accessibilityLiveRegion="polite">
              <T v={roomy ? 'h1' : 'h2'} color={brand.white} accessibilityRole="header">
                {title}
              </T>
              <T v="body" color={brand.white} style={{ opacity: 0.9 }}>
                {body}
              </T>
            </View>
            {found ? (
              <Button
                label={tr.city.goOn(found.name)}
                icon="check"
                variant="light"
                onPress={() => choose(found)}
                full
              />
            ) : (
              <Button
                label={tr.city.locate}
                icon="gps"
                variant="light"
                accessibilityLabel={search.state === 'looking' ? tr.city.looking : tr.city.locate}
                state={search.state === 'looking' ? 'loading' : 'idle'}
                onPress={locate}
                full
              />
            )}
          </View>
        </View>

        {others.length ? (
          <View style={styles.list}>
            <T v="label" muted accessibilityRole="header" style={{ marginLeft: space.xs }}>
              {found ? tr.city.orOther : tr.city.orPick}
            </T>
            {cities.length >= settings.searchFrom ? (
              <Field
                label={tr.city.search}
                value={typed}
                onChangeText={setTyped}
                icon="search"
                autoCorrect={false}
                returnKeyType="search"
              />
            ) : null}
            {shown.length ? (
              <View
                style={styles.grid}
                onLayout={(e: LayoutChangeEvent) => setGridWidth(e.nativeEvent.layout.width)}
              >
                {rows.map((row) => (
                  <View key={row[0].id} style={styles.row}>
                    {row.map((city) => (
                      <CityCard
                        key={city.id}
                        city={city}
                        height={cardHeight}
                        km={near?.find(({ area }) => area === city)?.km}
                        on={city.id === chosenId}
                        onPress={() => choose(city)}
                      />
                    ))}
                  </View>
                ))}
              </View>
            ) : (
              <Empty
                icon="search"
                title={tr.city.noMatch(typed.trim())}
                body={tr.city.noMatchBody}
                action={tr.city.showAll}
                onAction={() => setTyped('')}
              />
            )}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** A city as its picture, under its name and who looks after it. */
function CityCard({
  city,
  height,
  km,
  on,
  onPress,
}: {
  city: City;
  height: number;
  km?: number;
  on: boolean;
  onPress: () => void;
}) {
  const tr = useT();
  const lang = useLangStore((s) => s.lang);
  const sub = [city.organisation[lang], km === undefined ? '' : tr.city.away(Math.round(km))]
    .filter(Boolean)
    .join(' · ');
  return (
    <Press
      onPress={onPress}
      strength="medium"
      style={[styles.city, { minHeight: height }]}
      accessibilityRole="button"
      accessibilityLabel={`${city.name}, ${sub}${on ? `, ${tr.city.on}` : ''}`}
    >
      <CityPicture city={city} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="h2" color={brand.white}>
          {city.name}
        </T>
        <T v="label" color={brand.white} style={{ opacity: 0.92 }}>
          {sub}
        </T>
      </View>
      <View style={styles.go}>
        <Icon name={on ? 'check' : 'arrowRight'} size={18} color={brand.black} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: space.md },
  pageRoomy: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: '6%' },
  block: { width: '100%', maxWidth: BLOCK.width, gap: space.md },
  blockWide: { flexDirection: 'row', justifyContent: 'center' },
  panel: {
    gap: space.xl,
    padding: space.lg,
    borderRadius: radius.hero,
    overflow: 'hidden',
    backgroundColor: brand.forest,
    justifyContent: 'space-between',
  },
  panelWide: { width: '40%' },
  panelAlone: { width: '100%', maxWidth: ALONE, alignSelf: 'center' },
  header: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  list: { flexGrow: 1, flexShrink: 1, gap: space.sm },
  grid: { flexGrow: 1, gap: space.md },
  row: { flexGrow: 1, flexDirection: 'row', gap: space.md },
  city: {
    flex: 1,
    padding: space.lg,
    borderRadius: radius.hero,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.md,
  },
  go: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brand.white,
  },
});
