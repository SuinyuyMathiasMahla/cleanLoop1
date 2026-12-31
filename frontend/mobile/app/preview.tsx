import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { useCityStore } from '@/store/cityStore';
import { RingMark } from '@/ui/Logo';
import { useTheme } from '@/theme/theme';

const IS_PREVIEW = process.env.EXPO_PUBLIC_PREVIEW === 'true';
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

/**
 * Preview-only entry point used to jump straight to a screen during design review.
 *
 *   /preview?scenario=busy&as=citizen@preview.test&to=/(citizen)/tabs/my-reports
 *
 * Loads the scenario into the stand-in, signs in as the given sample account (or signs
 * out when `as` is empty) and opens `to`, in the first city unless another was chosen;
 * `to=/city` shows that page as on a first launch. Outside preview mode it only redirects home,
 * so the route is inert in real builds.
 */
export default function PreviewEntry() {
  const { scenario, as, to } = useLocalSearchParams<{
    scenario?: string;
    as?: string;
    to?: string;
  }>();
  const router = useRouter();
  const c = useTheme();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!IS_PREVIEW) return;
    let cancelled = false;
    (async () => {
      try {
        if (scenario) {
          const res = await fetch(`${API_URL}/__reset?data=${encodeURIComponent(scenario)}`, {
            method: 'POST',
          });
          if (!res.ok) throw new Error(`Could not load scenario "${scenario}"`);
        }
        const { cities, cityId, setCity, clear } = useCityStore.getState();
        if (to === '/city') clear();
        else if (!cityId) setCity(cities[0].id);
        const auth = useAuthStore.getState();
        if (auth.user) await auth.logout();
        // Preview mode accepts any password for the sample accounts
        if (as) await useAuthStore.getState().login(as, 'preview-password');
        if (!cancelled) router.replace((to || '/') as Href);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scenario, as, to, router]);

  if (!IS_PREVIEW) return <Redirect href="/" />;

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
        backgroundColor: c.bg,
      }}
    >
      <RingMark size={72} />
      {error ? <Text style={{ color: c.ink, textAlign: 'center' }}>{error}</Text> : null}
    </View>
  );
}
