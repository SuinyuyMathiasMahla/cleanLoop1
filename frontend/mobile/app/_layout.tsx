import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useReportStore } from '@/store/reportStore';
import { useOutboxSync } from '@/hooks/useOutboxSync';
import { PreviewBanner } from '@/components/common/PreviewBanner';
import { useTheme, useThemeStore } from '@/theme/theme';
import { useLangStore } from '@/i18n';
import { useCityStore } from '@/store/cityStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AuthGate() {
  const { user, isLoading, loadStoredAuth } = useAuthStore();
  const router = useRouter();
  const segments = useSegments();
  const cityId = useCityStore((s) => s.cityId);
  useOutboxSync();

  useEffect(() => {
    loadStoredAuth();
  }, [loadStoredAuth]);

  // Never show one account's alerts/reports to the next person who signs in
  useEffect(() => {
    if (!user) {
      useNotificationStore.getState().reset();
      useReportStore.setState({ myReports: [], myLoaded: false, allReports: [] });
    }
  }, [user]);

  useEffect(() => {
    if (isLoading) return;
    // The preview entry route signs in and navigates on its own (app/preview.tsx)
    if (segments[0] === 'preview') return;

    // Everything after this belongs to one city, so a new install chooses it first. The
    // page itself goes on from there, and may be opened again to change it.
    if (segments[0] === 'city') return;
    if (!cityId) {
      router.replace('/city');
      return;
    }

    const inAuthGroup = segments[0] === 'auth';
    const inGuestGroup = segments[0] === '(guest)';
    const inCitizenGroup = segments[0] === '(citizen)';
    const inCrewGroup = segments[0] === '(crew)';

    if (!user) {
      if (!inGuestGroup && !inAuthGroup) router.replace('/(guest)');
      return;
    }

    // Normalize to lowercase — Cognito returns 'CREW', 'CITIZEN', 'ADMIN'
    const role = user.role?.toLowerCase();

    if (role === 'admin') {
      if (!inGuestGroup && !inAuthGroup) router.replace('/(guest)');
      return;
    }

    if (role === 'crew') {
      if (!inCrewGroup) router.replace('/(crew)/tabs');
      return;
    }

    // Citizens (and any unknown role) belong in the citizen group
    if (!inCitizenGroup) router.replace('/(citizen)/tabs');
  }, [user, isLoading, cityId, segments, router]);

  return null;
}

export default function RootLayout() {
  const c = useTheme();
  const themeLoaded = useThemeStore((s) => s.loaded);
  const loadTheme = useThemeStore((s) => s.load);
  const loadLang = useLangStore((s) => s.load);
  const cityLoaded = useCityStore((s) => s.loaded);
  const loadCity = useCityStore((s) => s.load);
  const [fontsLoaded] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
  });

  useEffect(() => {
    loadTheme();
    loadLang();
    loadCity();
  }, [loadTheme, loadLang, loadCity]);

  // Keep the splash up until the font, the saved theme and the city are ready, so the first
  // frame is already in the right theme and type.
  const ready = fontsLoaded && themeLoaded && cityLoaded;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <AuthGate />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="city" />
        <Stack.Screen name="(guest)" />
        <Stack.Screen name="(citizen)" />
        <Stack.Screen name="(crew)" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="preview" />
      </Stack>
      <PreviewBanner />
    </SafeAreaProvider>
  );
}
