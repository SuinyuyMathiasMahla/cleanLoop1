import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { MapPicture } from '@/ui/TileMap';
import { T } from '@/ui/core';
import { brand, radius } from '@/theme/tokens';
import map from '@/config/map.json';
import type { City } from '@/utils/areas';

// Pictures that ship with the app, so the first screen has one without a connection.
const SHIPPED: Record<string, ImageSourcePropType> = {
  // Metro bundles images through require; there is no typed import for them here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  fako: require('../../assets/images/fako.jpg'),
};

/**
 * A city's picture, filling whatever holds it. A city without a picture is shown by the map of
 * its streets, over plain forest until that loads. One too small for the map's credit leaves it
 * to the page (`credit={false}`).
 */
export function CityPicture({
  city,
  credit = true,
}: {
  city: Pick<City, 'picture' | 'latitude' | 'longitude'>;
  credit?: boolean;
}) {
  const { picture } = city;
  const source =
    picture &&
    (SHIPPED[picture] ?? (picture.startsWith('https://') ? { uri: picture } : undefined));
  return (
    <View style={[styles.fill, { backgroundColor: brand.forest }]} pointerEvents="none">
      {source ? (
        <Image source={source} style={styles.picture} resizeMode="cover" accessible={false} />
      ) : (
        <>
          <MapPicture center={city} />
          <View style={[styles.fill, styles.tint]} />
          {credit ? (
            <T v="caption" color={brand.black} style={styles.label}>
              {map.attribution}
            </T>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  // Sage over the map, so its roads keep to the app's colours
  tint: { backgroundColor: 'rgba(167,185,160,0.5)' },
  label: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: brand.white,
  },
  picture: { width: '100%', height: '100%' },
});
