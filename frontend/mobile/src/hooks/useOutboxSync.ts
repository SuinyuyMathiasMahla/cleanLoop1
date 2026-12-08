import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { useAuthStore } from '@/store/authStore';
import { useOutboxStore } from '@/store/outboxStore';

/** How often to try again while reports are waiting and nothing else has prompted it. */
const RETRY_MS = 45_000;

/**
 * Sends waiting reports when the app opens, when the phone gets a connection back, when
 * the app comes to the front, when a citizen signs in, and every 45 seconds while any
 * are waiting.
 */
export function useOutboxSync() {
  const userId = useAuthStore((s) => s.user?.userId);
  const waiting = useOutboxStore((s) => s.items.length);

  useEffect(() => {
    const flush = () => useOutboxStore.getState().flush();
    useOutboxStore.getState().load().then(flush);

    const net = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) flush();
    });
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') flush();
    });
    return () => {
      net.remove();
      app.remove();
    };
  }, []);

  // A citizen's own reports wait for them to be signed in
  useEffect(() => {
    if (userId) useOutboxStore.getState().flush();
  }, [userId]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => useOutboxStore.getState().flush(), RETRY_MS);
    return () => clearInterval(timer);
  }, [waiting]);
}
