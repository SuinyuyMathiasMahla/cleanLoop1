import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  LayoutChangeEvent,
  Linking,
  PanResponder,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { Button, IconButton } from './Button';
import { Icon, Press, T, haptic } from './core';
import { useTheme } from '@/theme/theme';
import { brand, radius } from '@/theme/tokens';
import { useT } from '@/i18n';
import map from '@/config/map.json';
import { Point, TILE, tilesFor, toPlace, toWorld } from '@/utils/mapMath';

/** Map pictures are loaded again each time the map has moved this far. */
const REDRAW_AFTER = TILE / 2;
const PIN = 44;

const clampZoom = (zoom: number) => Math.min(map.zoom.max, Math.max(map.zoom.min, zoom));

const tileSource = (zoom: number, x: number, y: number) => ({
  uri: map.tileUrl.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y)),
  // OpenStreetMap asks apps to say who they are; browsers do it on their own
  ...(Platform.OS === 'web' ? {} : { headers: { 'User-Agent': map.userAgent } }),
});

/**
 * A map with a pin fixed in the middle: the person moves the map until the pin is on the
 * spot. It works the same on phones and in the browser and needs no map key. Pictures only
 * load for the part being looked at.
 */
export function TileMap({
  center,
  zoom,
  height,
  label,
  onMove,
  onLoaded,
}: {
  center: Point;
  zoom: number;
  height: number;
  label: string;
  /** `moved` is false when only the zoom changed. */
  onMove: (center: Point, zoom: number, moved: boolean) => void;
  /** Whether the map can be seen: true with the first picture, false when none comes. */
  onLoaded: (loaded: boolean) => void;
}) {
  const c = useTheme();
  const tr = useT();
  const [width, setWidth] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Pictures are placed from this point, which stays while the map is moved at one zoom, so
  // loading more of them never makes the others jump.
  const at = toWorld(center, zoom);
  const origin = useRef({ ...at, zoom });
  const drag = useRef(new Animated.ValueXY()).current;
  const scale = useRef(new Animated.Value(1)).current;
  const known = useRef(at);
  if (origin.current.zoom !== zoom) origin.current = { ...at, zoom };

  // A new centre or zoom from outside (an area was picked, a button was pressed)
  const { x, y } = at;
  useEffect(() => {
    known.current = { x, y };
    drag.setValue({ x: origin.current.x - x, y: origin.current.y - y });
    scale.setValue(1);
  }, [x, y, zoom, drag, scale]);

  const latest = useRef({ zoom, onMove });
  latest.current = { zoom, onMove };

  const pan = useMemo(() => {
    let start = known.current;
    let reported = known.current;
    let spread = 0;
    let factor = 1;
    const spreadOf = (touches: { pageX: number; pageY: number }[]) =>
      touches.length > 1
        ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY)
        : 0;
    const report = (point: { x: number; y: number }, nextZoom: number, moved: boolean) => {
      reported = point;
      latest.current.onMove(toPlace(point, latest.current.zoom), nextZoom, moved);
    };
    const end = () => {
      const { zoom: now } = latest.current;
      const next = clampZoom(now + Math.round(Math.log2(factor)));
      if (next === now) scale.setValue(1);
      report(known.current, next, known.current !== start);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // The page behind must not scroll while the map is moved
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start = known.current;
        reported = start;
        spread = 0;
        factor = 1;
      },
      onPanResponderMove: (event, { dx, dy }) => {
        const touches = event.nativeEvent.touches ?? [];
        if (touches.length > 1) {
          const now = spreadOf(touches);
          if (!spread) spread = now;
          factor = spread ? now / spread : 1;
          scale.setValue(factor);
          return;
        }
        // The last finger of a pinch does not drag the map
        if (spread || Math.hypot(dx, dy) < 3) return;
        known.current = { x: start.x - dx, y: start.y - dy };
        drag.setValue({
          x: origin.current.x - known.current.x,
          y: origin.current.y - known.current.y,
        });
        const far = Math.max(
          Math.abs(known.current.x - reported.x),
          Math.abs(known.current.y - reported.y),
        );
        if (far > REDRAW_AFTER) report(known.current, latest.current.zoom, true);
      },
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  }, [drag, scale]);

  const zoomBy = (step: number) => {
    haptic();
    onMove(center, clampZoom(zoom + step), false);
  };

  const tiles = width ? tilesFor(at, { width, height }, zoom) : [];
  const { x: ox, y: oy } = origin.current;

  return (
    <View
      style={[styles.map, { height, backgroundColor: c.surface2 }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      <View
        {...pan.panHandlers}
        accessible
        accessibilityLabel={label}
        testID="map"
        style={[StyleSheet.absoluteFill, Platform.OS === 'web' && (webDrag as object)]}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ scale }, { translateX: drag.x }, { translateY: drag.y }] },
          ]}
        >
          {tiles.map((tile) => (
            <Image
              key={`${attempt}/${zoom}/${tile.x}/${tile.y}`}
              source={tileSource(zoom, tile.x, tile.y)}
              fadeDuration={120}
              accessible={false}
              onLoad={() => {
                if (loaded) return;
                setLoaded(true);
                setFailed(false);
                onLoaded(true);
              }}
              onError={() => {
                if (loaded || failed) return;
                setFailed(true);
                onLoaded(false);
              }}
              style={{
                position: 'absolute',
                width: TILE,
                height: TILE,
                left: tile.x * TILE - ox + width / 2,
                top: tile.y * TILE - oy + height / 2,
              }}
            />
          ))}
        </Animated.View>
      </View>

      {failed ? (
        <View style={[styles.offline, { backgroundColor: c.surface }]}>
          <Icon name="offline" size={28} color={c.muted} />
          <T v="title" center>
            {tr.place.offline}
          </T>
          <T v="small" muted center>
            {tr.place.offlineBody}
          </T>
          <Button
            label={tr.common.retry}
            icon="refresh"
            variant="tonal"
            small
            onPress={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          />
        </View>
      ) : (
        <>
          {loaded ? null : (
            <View pointerEvents="none" style={styles.loading}>
              <ActivityIndicator color={c.primary} />
              <T v="small" muted>
                {tr.common.loading}
              </T>
            </View>
          )}
          <View pointerEvents="none" style={styles.pin}>
            <View style={styles.pinHead}>
              <Icon name="pinOn" size={26} color={brand.white} />
            </View>
            <View style={styles.pinStem} />
          </View>
          <View style={styles.zoom}>
            <IconButton
              icon="plus"
              label={tr.place.zoomIn}
              variant="light"
              disabled={zoom >= map.zoom.max}
              onPress={() => zoomBy(1)}
            />
            <IconButton
              icon="minus"
              label={tr.place.zoomOut}
              variant="light"
              disabled={zoom <= map.zoom.min}
              onPress={() => zoomBy(-1)}
            />
          </View>
          <Press
            onPress={() => Linking.openURL(map.attributionUrl).catch(() => {})}
            accessibilityRole="link"
            hitSlop={12}
            style={styles.credit}
          >
            <T v="caption" color={brand.black} style={{ fontSize: 11 }}>
              {map.attribution}
            </T>
          </Press>
        </>
      )}
    </View>
  );
}

const webDrag = { touchAction: 'none', cursor: 'grab', userSelect: 'none' };

const styles = StyleSheet.create({
  map: { borderRadius: radius.card, overflow: 'hidden' },
  // The stem's foot is the middle of the map
  pin: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '50%',
    alignItems: 'center',
  },
  pinHead: {
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    borderWidth: 3,
    borderColor: brand.white,
    backgroundColor: brand.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinStem: { width: 4, height: 14, borderRadius: 2, backgroundColor: brand.forest },
  loading: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '58%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  zoom: { position: 'absolute', right: 10, top: 10, gap: 8 },
  credit: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  offline: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
  },
});
