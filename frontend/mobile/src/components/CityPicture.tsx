import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { MapPicture } from '@/ui/TileMap';
import { T } from '@/ui/core';
import { brand } from '@/theme/tokens';
import map from '@/config/map.json';
import type { City } from '@/utils/areas';

// Pictures that ship with the app, so the first screen has one without a connection.
const SHIPPED: Record<string, ImageSourcePropType> = {
  // Metro bundles images through require; there is no typed import for them here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  fako: require('../../assets/images/fako.jpg'),
};

/**
 * A city's picture, filling whatever holds it, dark enough for white words. A city without a
 * picture is shown by the map of its streets, over plain forest until that loads.
 */
export function CityPicture({
  city,
  shade = 0.42,
}: {
  city: Pick<City, 'picture' | 'latitude' | 'longitude'>;
  shade?: number;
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
        <MapPicture center={city} />
      )}
      <View
        style={[
          styles.fill,
          { backgroundColor: source ? `rgba(12,24,16,${shade})` : 'rgba(30,53,39,0.78)' },
        ]}
      />
      {source ? null : (
        <T v="caption" color={brand.white} style={styles.credit}>
          {map.attribution}
        </T>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  credit: { position: 'absolute', top: 18, right: 20, opacity: 0.85 },
  picture: { width: '100%', height: '100%' },
});
