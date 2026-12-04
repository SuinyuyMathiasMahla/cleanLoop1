import { Tabs, useRouter } from 'expo-router';
import { useNotificationStore } from '@/store/notificationStore';
import { useNotificationSync } from '@/hooks/useNotificationSync';
import { FloatingTabBar } from '@/ui/TabBar';
import { useT } from '@/i18n';

export default function CrewLayout() {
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
            { name: 'tabs/tasks', label: tr.nav.tasks, icon: 'tasks', iconOn: 'tasksOn' },
            { name: 'tabs/report', label: tr.nav.record, icon: 'chart', iconOn: 'chart' },
            {
              name: 'tabs/notifications',
              label: tr.nav.alerts,
              icon: 'bell',
              iconOn: 'bellOn',
              badge: unreadCount,
            },
          ]}
        />
      )}
    >
      <Tabs.Screen name="tabs/index" />
      <Tabs.Screen name="tabs/tasks" />
      <Tabs.Screen name="tabs/report" />
      <Tabs.Screen name="tabs/notifications" />
      <Tabs.Screen name="tabs/profile" options={{ href: null }} />
      <Tabs.Screen name="task/[id]" options={{ href: null }} />
    </Tabs>
  );
}
