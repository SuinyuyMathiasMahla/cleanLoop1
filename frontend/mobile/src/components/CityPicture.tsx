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
 * A city's picture, filling whatever holds it, dark enough for white words. A city without a
 * picture is shown by the map of its streets, over plain forest until that loads. `clear` is for
 * a picture with no words over it: its own colours, and the map's credit on a label. A picture
 * too small for the credit leaves it to the page (`credit={false}`).
 */
export function CityPicture({
  city,
  shade = 0.42,
  clear,
  credit = true,
}: {
  city: Pick<City, 'picture' | 'latitude' | 'longitude'>;
  shade?: number;
  clear?: boolean;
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
        <MapPicture center={city} />
      )}
      <View
        style={[
          styles.fill,
          {
            backgroundColor: source
              ? `rgba(12,24,16,${clear ? 0 : shade})`
              : clear
                ? 'rgba(167,185,160,0.5)'
                : 'rgba(30,53,39,0.78)',
          },
        ]}
      />
      {source || !credit ? null : (
        <T
          v="caption"
          color={clear ? brand.black : brand.white}
          style={clear ? styles.label : styles.credit}
        >
          {map.attribution}
        </T>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  credit: { position: 'absolute', top: 18, right: 20, opacity: 0.85 },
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
