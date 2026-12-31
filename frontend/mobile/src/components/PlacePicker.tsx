import React, { useRef, useState } from 'react';
import { Animated, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader, Screen } from '@/ui/Screen';
import { useGrid } from '@/ui/grid';
import { Button } from '@/ui/Button';
import { Banner, Chip } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { T } from '@/ui/core';
import { TileMap } from '@/ui/TileMap';
import { space } from '@/theme/tokens';
import { useCity, useCityStore } from '@/store/cityStore';
import { useT } from '@/i18n';
import type { Place } from '@/services/location';
import map from '@/config/map.json';
import { Area, areaAt, findAreas } from '@/utils/areas';
import type { Point } from '@/utils/mapMath';

/** Height of everything on the page but the map, so the whole step fits most phones. */
const AROUND_THE_MAP = 470;
/** The same on a wide screen: the header, the hint and the margins. */
const AROUND_A_WIDE_MAP = 160;

/**
 * Setting the place by hand: pick the area by name, move the map until the pin is on the
 * waste, and name a landmark for the crew. Without a usable map the area alone will do, and
 * an administrator finds the spot from the landmark.
 */
export function PlacePicker({
  start,
  onBack,
  onDone,
}: {
  /** Where the map opens: the place found or set before, if there is one. */
  start: Place | null;
  onBack: () => void;
  onDone: (place: Place) => void;
}) {
  const tr = useT();
  const city = useCity();
  // The pin may end up in another city than the one chosen
  const allAreas = useCityStore((s) => s.cities).flatMap((one) => one.areas);
  const insets = useSafeAreaInsets();
  const height = useWindowDimensions().height - insets.top - insets.bottom;
  const { gutter, wide } = useGrid();
  const { style: shakeStyle, shake } = useShake();
  const exact = start?.precision === 'exact';
  const [center, setCenter] = useState<Point>(start ?? city);
  const [zoom, setZoom] = useState(start ? map.zoom.area : map.zoom.start);
  const [area, setArea] = useState<Area | undefined>(
    () => start?.area ?? (start ? areaAt(allAreas, start, map.areaNameKm) : undefined),
  );
  const [typed, setTyped] = useState(area?.name ?? '');
  // The pin was put somewhere on purpose, not left in the middle of an area
  const [moved, setMoved] = useState(exact);
  const [seen, setSeen] = useState<boolean | null>(null);
  const [landmark, setLandmark] = useState(start?.landmark ?? '');
  const landmarkField = useRef<TextInput>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');

  const found = findAreas(city.areas, typed === area?.name ? '' : typed);
  const noLandmark = landmark.trim().length < map.landmarkMin;

  function pick(next: Area) {
    setArea(next);
    setTyped(next.name);
    setCenter({ latitude: next.latitude, longitude: next.longitude });
    setZoom(map.zoom.area);
    setMoved(false);
    setError('');
  }

  function refuse(message: string) {
    setError(message);
    setTried(true);
    shake();
  }

  function finish(precision: Place['precision']) {
    if (precision === 'area' && !area) return refuse(tr.place.errArea);
    if (precision === 'exact' && !moved) return refuse(tr.place.errMove);
    if (precision === 'exact' && zoom < map.zoom.exact) return refuse(tr.place.errZoom);
    if (noLandmark) {
      // Said under the field itself, which the focus brings into view
      refuse('');
      landmarkField.current?.focus();
      return;
    }
    const spot = precision === 'area' ? area! : center;
    // The pin may have left the area picked first
    const near = precision === 'area' ? area : areaAt(allAreas, center, map.areaNameKm);
    onDone({
      latitude: spot.latitude,
      longitude: spot.longitude,
      address: [landmark.trim(), near?.name].filter(Boolean).join(', '),
      source: 'manual',
      precision,
      landmark: landmark.trim(),
      area: near,
    });
  }

  const chips = found.map((a) => (
    <Chip key={a.name} label={a.name} on={a.name === area?.name} onPress={() => pick(a)} />
  ));
  const search = (
    <>
      <Field
        label={tr.place.area}
        value={typed}
        onChangeText={setTyped}
        placeholder={tr.place.areaPlaceholder(city.areas[0]?.name ?? city.name)}
        autoCorrect={false}
        selectTextOnFocus
        returnKeyType="search"
        onSubmitEditing={() => found[0] && typed.trim() && pick(found[0])}
        icon="search"
      />
      {found.length && wide ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>
      ) : found.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}
        >
          {chips}
        </ScrollView>
      ) : (
        <T v="small" muted accessibilityLiveRegion="polite">
          {tr.place.noArea(typed.trim())}
        </T>
      )}
    </>
  );
  const picture = (
    <>
      <TileMap
        center={center}
        zoom={zoom}
        height={
          wide
            ? Math.max(300, Math.min(620, height - AROUND_A_WIDE_MAP))
            : Math.max(210, Math.min(460, height - AROUND_THE_MAP))
        }
        label={tr.place.mapLabel}
        onLoaded={setSeen}
        onMove={(next, nextZoom, byHand) => {
          setCenter(next);
          setZoom(nextZoom);
          if (byHand) {
            setMoved(true);
            setError('');
          }
        }}
      />
      {seen === false ? null : (
        <T v="small" muted>
          {tr.place.hint}
        </T>
      )}
    </>
  );
  const landmarkInput = (
    <Field
      ref={landmarkField}
      label={tr.place.landmark}
      value={landmark}
      onChangeText={(text) => {
        setLandmark(text);
        setError('');
      }}
      placeholder={tr.place.landmarkPlaceholder}
      maxLength={map.landmarkMax}
      error={noLandmark ? tr.place.errLandmark : undefined}
      showError={tried}
      icon="flag"
    />
  );
  const answers = (
    <Animated.View style={[{ gap: space.sm, paddingTop: wide ? 0 : space.md }, shakeStyle]}>
      {error ? <Banner icon="danger" text={error} /> : null}
      {seen === false ? null : (
        <Button label={tr.place.useSpot} icon="pin" onPress={() => finish('exact')} full />
      )}
      <Button
        label={tr.place.areaOnly}
        variant={seen === false ? 'primary' : 'tonal'}
        onPress={() => finish('area')}
        full
      />
    </Animated.View>
  );

  if (wide) {
    return (
      <Screen header={<BackHeader title={tr.place.title} onBack={onBack} />}>
        <View style={{ flexDirection: 'row', gap: 40, paddingTop: space.sm }}>
          <View style={{ flex: 1, gap: space.md }}>{picture}</View>
          <View style={{ width: 380, gap: space.lg }}>
            {search}
            {landmarkInput}
            {answers}
          </View>
        </View>
      </Screen>
    );
  }
  return (
    <Screen header={<BackHeader title={tr.place.title} onBack={onBack} />} footer={answers}>
      <View style={{ gap: space.md, paddingTop: space.sm }}>
        {search}
        {picture}
        {landmarkInput}
      </View>
    </Screen>
  );
}
