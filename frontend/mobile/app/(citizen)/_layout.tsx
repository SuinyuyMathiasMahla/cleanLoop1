import { Tabs, useRouter } from 'expo-router';
import { useNotificationStore } from '@/store/notificationStore';
import { useNotificationSync } from '@/hooks/useNotificationSync';
import { FloatingTabBar } from '@/ui/TabBar';
import { useT } from '@/i18n';

export default function CitizenLayout() {
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const router = useRouter();
  const tr = useT();
  useNotificationSync();

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <FloatingTabBar
          {...props}
          badgeLabel={tr.nav.unread}
          tabs={[
            { name: 'tabs/index', label: tr.nav.home, icon: 'home', iconOn: 'homeOn' },
            {
              name: 'tabs/my-reports',
              label: tr.nav.reports,
              icon: 'reports',
              iconOn: 'reportsOn',
            },
            {
              name: 'tabs/notifications',
              label: tr.nav.alerts,
              icon: 'bell',
              iconOn: 'bellOn',
              badge: unreadCount,
            },
          ]}
          action={{
            label: tr.nav.report,
            icon: 'camera',
            onPress: () => router.navigate('/(citizen)/tabs/report'),
          }}
        />
      )}
    >
      <Tabs.Screen name="tabs/index" />
      <Tabs.Screen name="tabs/my-reports" />
      <Tabs.Screen name="tabs/notifications" />
      <Tabs.Screen name="tabs/report" options={{ href: null }} />
      <Tabs.Screen name="tabs/profile" options={{ href: null }} />
      <Tabs.Screen name="report/[id]" options={{ href: null }} />
    </Tabs>
  );
}
