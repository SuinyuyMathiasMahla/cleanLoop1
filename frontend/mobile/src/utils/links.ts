import { Linking, Platform, Share } from 'react-native';

/** Opens a place in the phone's own map app, or OpenStreetMap on the web. */
export function openInMaps(lat: number, lng: number) {
  const q = `${lat},${lng}`;
  const url = Platform.select({
    ios: `maps:0,0?q=${q}`,
    android: `geo:0,0?q=${q}`,
    default: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`,
  });
  Linking.openURL(url!).catch(() => {});
}

/** The phone's share sheet (WhatsApp first for most people); a browser without one copies. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'closed'> {
  try {
    if (Platform.OS === 'web' && !globalThis.navigator?.share) {
      await globalThis.navigator.clipboard.writeText(text);
      return 'copied';
    }
    await Share.share({ message: text });
    return 'shared';
  } catch {
    return 'closed'; // Closed without choosing an app
  }
}
