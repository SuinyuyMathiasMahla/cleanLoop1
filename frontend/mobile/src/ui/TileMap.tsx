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
import { useCity } from '@/store/cityStore';
import { useT } from '@/i18n';
import map from '@/config/map.json';
import { Point, TILE, fitTo, tilesFor, toPlace, toWorld } from '@/utils/mapMath';

/** Map pictures are loaded again each time the map has moved this far. */
const REDRAW_AFTER = TILE / 2;
const PIN = 44;

const clampZoom = (zoom: number) => Math.min(map.zoom.max, Math.max(map.zoom.min, zoom));

const tileUri = (zoom: number, x: number, y: number) =>
  map.tileUrl.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y));

/**
 * OpenStreetMap blocks apps that do not say who they are or that refuse saved copies.
 * Browsers do both right on their own. On Android the headers are only sent when the
 * source is a list, and the default cache mode asks for no saved copies.
 */
const tileSource = (zoom: number, x: number, y: number) =>
  Platform.OS === 'web'
    ? { uri: tileUri(zoom, x, y) }
    : [
        {
          uri: tileUri(zoom, x, y),
          headers: { 'User-Agent': map.userAgent },
          cache: 'force-cache' as const,
        },
      ];

/** Said in place of the map when none of its pictures come. */
function NoMap({ body, onRetry }: { body?: string; onRetry: () => void }) {
  const c = useTheme();
  const tr = useT();
  return (
    <View style={[styles.offline, { backgroundColor: c.surface }]}>
      <Icon name="offline" size={28} color={c.muted} />
      <T v="title" center>
        {tr.place.offline}
      </T>
      {body ? (
        <T v="small" muted center>
          {body}
        </T>
      ) : null}
      <Button label={tr.common.retry} icon="refresh" variant="tonal" small onPress={onRetry} />
    </View>
  );
}

function Credit({ right }: { right?: boolean }) {
  return (
    <Press
      onPress={() => Linking.openURL(map.attributionUrl).catch(() => {})}
      accessibilityRole="link"
      hitSlop={12}
      style={[styles.credit, right ? { right: 8 } : { left: 8 }]}
    >
      <T v="caption" color={brand.black} style={{ fontSize: 11 }}>
        {map.attribution}
      </T>
    </Press>
  );
}

function PinHead({ color, ink }: { color: string; ink: string }) {
  return (
    <>
      <View style={[styles.pinHead, { backgroundColor: color }]}>
        <Icon name="pinOn" size={26} color={ink} />
      </View>
      <View style={[styles.pinStem, { backgroundColor: color }]} />
    </>
  );
}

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
        <NoMap
          body={tr.place.offlineBody}
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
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
            <PinHead color={brand.forest} ink={brand.white} />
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
          <Credit />
        </>
      )}
    </View>
  );
}

export interface Site extends Point {
  id: string;
  label: string;
  /** Someone is working there. */
  active: boolean;
}

/**
 * A still map that shows every site at once. It does not move, so a finger on it scrolls
 * the page as anywhere else; pressing a pin opens its site.
 */
export function SitesMap({
  sites,
  height,
  onPress,
}: {
  sites: Site[];
  height: number;
  onPress: (id: string) => void;
}) {
  const city = useCity();
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const view = { width, height };
  const { center, zoom } = sites.length
    ? fitTo(sites, view, { min: map.zoom.min, max: map.zoom.area }, PIN + 16)
    : { center: city, zoom: map.zoom.start };
  const at = toWorld(center, zoom);

  return (
    <View
      style={[styles.map, { height, backgroundColor: c.surface2 }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      {(width ? tilesFor(at, view, zoom, 0) : []).map((tile) => (
        <Image
          key={`${attempt}/${zoom}/${tile.x}/${tile.y}`}
          source={tileSource(zoom, tile.x, tile.y)}
          accessible={false}
          onLoad={() => {
            setLoaded(true);
            setFailed(false);
          }}
          onError={() => setFailed(!loaded)}
          style={{
            position: 'absolute',
            width: TILE,
            height: TILE,
            left: tile.x * TILE - at.x + width / 2,
            top: tile.y * TILE - at.y + height / 2,
          }}
        />
      ))}
      {failed ? (
        <NoMap
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : (
        <>
          {width
            ? sites.map((site) => {
                const spot = toWorld(site, zoom);
                return (
                  <Press
                    key={site.id}
                    onPress={() => onPress(site.id)}
                    accessibilityRole="button"
                    accessibilityLabel={site.label}
                    style={{
                      position: 'absolute',
                      alignItems: 'center',
                      width: PIN,
                      left: spot.x - at.x + width / 2 - PIN / 2,
                      bottom: height / 2 - (spot.y - at.y),
                    }}
                  >
                    <PinHead
                      color={site.active ? brand.sage : brand.forest}
                      ink={site.active ? brand.black : brand.white}
                    />
                  </Press>
                );
              })
            : null}
          <Credit right />
        </>
      )}
    </View>
  );
}

/** The streets around a place as a still picture, filling whatever holds it. */
export function MapPicture({ center }: { center: Point }) {
  const [view, setView] = useState({ width: 0, height: 0 });
  const zoom = map.zoom.picture;
  const at = toWorld(center, zoom);
  return (
    <View
      style={styles.picture}
      onLayout={(e: LayoutChangeEvent) => setView(e.nativeEvent.layout)}
      accessible={false}
    >
      {(view.width ? tilesFor(at, view, zoom, 0) : []).map((tile) => (
        <Image
          key={`${tile.x}/${tile.y}`}
          source={tileSource(zoom, tile.x, tile.y)}
          accessible={false}
          style={{
            position: 'absolute',
            width: TILE,
            height: TILE,
            left: tile.x * TILE - at.x + view.width / 2,
            top: tile.y * TILE - at.y + view.height / 2,
          }}
        />
      ))}
    </View>
  );
}

const webDrag = { touchAction: 'none', cursor: 'grab', userSelect: 'none' };

const styles = StyleSheet.create({
  map: { borderRadius: radius.card, overflow: 'hidden' },
  picture: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinStem: { width: 4, height: 14, borderRadius: 2 },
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
