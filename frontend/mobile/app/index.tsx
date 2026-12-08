import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { useAuthStore } from '@/store/authStore';
import { RingMark } from '@/ui/Logo';
import { useTheme } from '@/theme/theme';

export default function Index() {
  const { user, isLoading } = useAuthStore();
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

  const role = user?.role?.toLowerCase();
  if (!user || role === 'admin') return <Redirect href="/(guest)" />;
  if (role === 'crew') return <Redirect href="/(crew)/tabs" />;
  return <Redirect href="/(citizen)/tabs" />;
}
