import React, { useMemo, useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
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
import map from '@/config/map.json';
import settings from '@/config/cityPicker.json';

type Search =
  | { state: 'idle' | 'looking' | 'denied' | 'failed' }
  | { state: 'done'; latitude: number; longitude: number };

/** From this width, and wider than tall, the question and the cities stand side by side. */
const SIDE_BY_SIDE = 700;
/** From this width up there is room for pictures side by side. */
const ROOMY = 520;
/** The question's part of the screen: of its width side by side, else at least of its height. */
const FIELD = { width: 0.42, height: 0.5, roomyHeight: 0.42 };
/** Up to this many cities are known by their pictures; more are read down a list of names. */
const PICTURES = 2;
/** The widest a line of text and a city card get. */
const MEASURE = 420;
const CARD = 440;

/** The margin every edge on the page lines up with. */
function gutterFor(width: number) {
  if (width < ROOMY) return space.xl;
  return width < 1000 ? 40 : Math.min(88, Math.round(width * 0.045));
}

/**
 * The first screen of a new install: which city the person is in, found from the phone's
 * position when they ask for it, or picked from the list. Later it changes that choice.
 *
 * One forest field runs to the edges of the screen and holds the one question and its one
 * button; everything else is quiet beside or below it. The two parts keep their places in every
 * state, so an answer changes words and a mark on the list, never the layout.
 */
export default function CityPage() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const wide = window.width >= SIDE_BY_SIDE && window.width > window.height;
  const roomy = window.width >= ROOMY;
  const gutter = gutterFor(window.width);
  const cities = useCityStore((s) => s.cities);
  const chosenId = useCityStore((s) => s.cityId);
  const setCity = useCityStore((s) => s.setCity);
  // What it was opened for does not change while the page closes
  const [first] = useState(!chosenId);
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [typed, setTyped] = useState('');

  const near = useMemo(
    () => (search.state === 'done' ? byDistance(cities, search) : undefined),
    [cities, search],
  );
  const found = search.state === 'done' ? cityAt(cities, search) : undefined;
  // The closest first once the position is known, which puts the city found at the top
  const all = near ? near.map(({ area }) => area) : findAreas(cities, '');
  const shown = typed.trim() ? findAreas(all, typed) : all;
  const pictures = cities.length <= (roomy ? PICTURES : 1);
  const perRow = roomy ? 2 : 1;
  const rows = Array.from({ length: Math.ceil(shown.length / perRow) }, (_, i) =>
    shown.slice(i * perRow, (i + 1) * perRow),
  );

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

  const switchers = (
    <View style={styles.side}>
      <LangButton variant={wide ? undefined : 'glass'} />
      <ThemeButton variant={wide ? undefined : 'glass'} />
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ flexGrow: 1, flexDirection: wide ? 'row' : 'column' }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="light-content" backgroundColor={c.hero} />
      <View
        style={[
          { backgroundColor: c.hero, paddingHorizontal: gutter },
          { paddingTop: insets.top + (roomy ? space.xxl : space.md) },
          wide
            ? { width: `${FIELD.width * 100}%`, paddingBottom: insets.bottom + space.xxl }
            : [
                styles.fieldAbove,
                { minHeight: window.height * (roomy ? FIELD.roomyHeight : FIELD.height) },
              ],
        ]}
      >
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
          {wide ? null : switchers}
        </View>
        <View style={wide ? styles.middle : styles.foot}>
          <View style={{ gap: space.md }} accessibilityLiveRegion="polite">
            <T v={roomy ? 'display' : 'h1'} color={c.onHero} accessibilityRole="header">
              {title}
            </T>
            <T v="body" color={c.onHero} style={styles.body}>
              {body}
            </T>
          </View>
          <View style={{ gap: space.md }}>
            {found ? (
              <Button
                label={tr.city.goOn(found.name)}
                icon="check"
                variant="light"
                onPress={() => choose(found)}
                full={!roomy}
                style={roomy && styles.button}
              />
            ) : (
              <Button
                label={tr.city.locate}
                icon="gps"
                variant="light"
                accessibilityLabel={search.state === 'looking' ? tr.city.looking : tr.city.locate}
                state={search.state === 'looking' ? 'loading' : 'idle'}
                onPress={locate}
                full={!roomy}
                style={roomy && styles.button}
              />
            )}
            <T v="small" color={brand.sage}>
              {tr.city.privacy}
            </T>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.canvas,
          { paddingHorizontal: gutter },
          wide
            ? { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xxl }
            : { paddingTop: roomy ? 40 : space.xl, paddingBottom: insets.bottom + space.xl },
        ]}
      >
        {wide ? <View style={[styles.header, styles.end]}>{switchers}</View> : null}
        <View style={[{ gap: space.lg }, wide && styles.middle]}>
          <T v="title" accessibilityRole="header">
            {found ? tr.city.all : tr.city.orPick}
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
            <View style={{ gap: roomy ? space.lg : space.md }}>
              {rows.map((row) => (
                <View key={row[0].id} style={styles.row}>
                  {row.map((city) => (
                    <CityCard
                      key={city.id}
                      city={city}
                      picture={pictures}
                      km={near?.find(({ area }) => area === city)?.km}
                      here={city === found}
                      on={city.id === chosenId}
                      onPress={() => choose(city)}
                    />
                  ))}
                  {/* Keeps the last card of an odd list as wide as the rest */}
                  {row.length < perRow && rows.length > 1 ? <View style={styles.cell} /> : null}
                </View>
              ))}
              {!pictures && shown.some((city) => !city.picture) ? (
                <T v="caption" muted>
                  {map.attribution}
                </T>
              ) : null}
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
      </View>
    </ScrollView>
  );
}

/** A city: its picture over its name when there are few, a small one beside it in a list. */
function CityCard({
  city,
  picture,
  km,
  here,
  on,
  onPress,
}: {
  city: City;
  picture: boolean;
  km?: number;
  here: boolean;
  on: boolean;
  onPress: () => void;
}) {
  const tr = useT();
  const c = useTheme();
  const lang = useLangStore((s) => s.lang);
  const sub = here
    ? tr.city.here
    : [city.organisation[lang], km === undefined ? '' : tr.city.away(Math.round(km))]
        .filter(Boolean)
        .join(' · ');
  const marked = here || on;
  return (
    <Press
      onPress={onPress}
      strength="medium"
      style={[
        styles.cell,
        styles.card,
        picture ? null : styles.cardRow,
        { backgroundColor: c.surface, borderColor: marked ? c.primary : c.surface },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${city.name}, ${sub}${on ? `, ${tr.city.on}` : ''}`}
    >
      <View style={picture ? styles.picture : styles.thumb}>
        <CityPicture city={city} clear credit={picture} />
      </View>
      <View style={[styles.caption, picture && styles.captionBelow]}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v={picture ? 'h2' : 'title'}>{city.name}</T>
          <T v="small" muted>
            {sub}
          </T>
        </View>
        <Icon
          name={marked ? 'check' : 'arrowRight'}
          size={22}
          color={marked ? c.primary : c.muted}
        />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  fieldAbove: {
    paddingBottom: space.xxl,
    borderBottomLeftRadius: radius.hero,
    borderBottomRightRadius: radius.hero,
  },
  header: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  end: { justifyContent: 'flex-end' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // The padding equals the header, so this is the middle of the screen and not of what is left
  middle: { flexGrow: 1, justifyContent: 'center', gap: space.xxl, paddingBottom: 48 },
  foot: { flexGrow: 1, justifyContent: 'flex-end', gap: space.xl, paddingTop: space.xxl },
  body: { maxWidth: MEASURE, opacity: 0.9 },
  button: { alignSelf: 'flex-start', paddingHorizontal: space.xxl },
  canvas: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  row: { flexDirection: 'row', gap: space.lg },
  cell: { flex: 1, maxWidth: CARD },
  // The picture's corners follow the card's: 24 less the 8 around it
  card: { padding: 6, borderWidth: 2, borderRadius: radius.card },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  picture: { aspectRatio: 1.5, borderRadius: radius.md, overflow: 'hidden' },
  thumb: { width: 72, height: 72, borderRadius: radius.md, overflow: 'hidden' },
  caption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
  },
  captionBelow: { paddingVertical: space.md },
});
