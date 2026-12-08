import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Small settings (theme, language) kept on the device: localStorage on the web,
// SecureStore on phones.
const isWeb = Platform.OS === 'web';

export async function readSetting(key: string): Promise<string | null> {
  try {
    if (isWeb) return globalThis.localStorage?.getItem(key) ?? null;
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function writeSetting(key: string, value: string): Promise<void> {
  try {
    if (isWeb) globalThis.localStorage?.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // A setting that fails to save only lasts until the app restarts.
  }
}

/** Reads synchronously where the platform allows it, so the first frame is right. */
export function readSettingSync(key: string): string | null {
  if (!isWeb) return null;
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
