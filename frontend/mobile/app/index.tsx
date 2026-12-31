import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { useAuthStore } from '@/store/authStore';
import { useCityStore } from '@/store/cityStore';
import { RingMark } from '@/ui/Logo';
import { useTheme } from '@/theme/theme';

export default function Index() {
  const { user, isLoading } = useAuthStore();
  const cityId = useCityStore((s) => s.cityId);
  const c = useTheme();

  if (isLoading) {
    return (
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}
      >
        <RingMark size={72} />
      </View>
    );
  }

  if (!cityId) return <Redirect href="/city" />;
  const role = user?.role?.toLowerCase();
  if (!user || role === 'admin') return <Redirect href="/(guest)" />;
  if (role === 'crew') return <Redirect href="/(crew)/tabs" />;
  return <Redirect href="/(citizen)/tabs" />;
}
