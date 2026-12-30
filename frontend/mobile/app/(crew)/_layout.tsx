import { useEffect } from 'react';
import { Tabs } from 'expo-router';
import { useNotificationStore } from '@/store/notificationStore';
import { useTaskStore } from '@/store/taskStore';
import { useNotificationSync } from '@/hooks/useNotificationSync';
import { FloatingTabBar } from '@/ui/TabBar';
import { NowBar } from '@/components/TaskCard';
import { useT } from '@/i18n';

export default function CrewLayout() {
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const tr = useT();
  useNotificationSync();
  const fetchTasks = useTaskStore((s) => s.fetchTasks);
  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <FloatingTabBar
          {...props}
          badgeLabel={tr.nav.unread}
          above={<NowBar />}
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
