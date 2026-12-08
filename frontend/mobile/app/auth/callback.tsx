import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { RingMark } from '@/ui/Logo';
import { T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { useT } from '@/i18n';

export default function AuthCallbackScreen() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const completeGoogleSignIn = useAuthStore((s) => s.completeGoogleSignIn);
  const [failed, setFailed] = useState(false);
  const handled = useRef(false);

  useEffect(() => {
    async function processUrl(url: string | null) {
      if (!url || handled.current) return;
      if (!url.startsWith('cleanloop://auth/callback')) return;
      handled.current = true;
      try {
        // The AuthGate in app/_layout.tsx moves on once the user is set.
        await completeGoogleSignIn(url);
      } catch {
        setFailed(true);
        setTimeout(() => router.replace('/auth/login'), 2500);
      }
    }
    // Cold start reads the launch URL; a warm start gets it as an event.
    Linking.getInitialURL().then(processUrl);
    const subscription = Linking.addEventListener('url', ({ url }) => processUrl(url));
    return () => subscription.remove();
  }, [completeGoogleSignIn, router]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        backgroundColor: c.bg,
        padding: 24,
      }}
    >
      <RingMark size={64} />
      {failed ? null : <ActivityIndicator color={c.primary} />}
      <T v="body" muted center accessibilityLiveRegion="polite">
        {failed ? tr.auth.googleFail : tr.auth.googleWait}
      </T>
    </View>
  );
}
