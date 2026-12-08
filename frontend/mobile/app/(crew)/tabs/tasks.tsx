import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { tasksApi, Task, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Chip, Empty, Skeleton } from '@/ui/blocks';
import { T } from '@/ui/core';
import { TaskCard } from '@/components/TaskCard';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { isMine, isNotStarted, isOpen, sortBySchedule, taskIdOf } from '@/utils/tasks';

type Filter = 'all' | 'todo' | 'in_progress' | 'done';

export default function TasksList() {
  const router = useRouter();
  const tr = useT();
  const userId = useAuthStore((s) => s.user?.userId ?? '');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await tasksApi.getAll();
      setTasks(data.tasks ?? []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const mine = useMemo(() => tasks.filter((t) => isMine(t, userId)), [tasks, userId]);
  const groups: Record<Filter, Task[]> = {
    all: mine,
    todo: mine.filter(isNotStarted),
    in_progress: mine.filter((t) => t.status === 'in_progress'),
    done: mine.filter((t) => !isOpen(t)),
  };
  const visible = sortBySchedule(groups[filter]);

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(crew)/tabs/profile')} />}
      refreshing={loading}
      onRefresh={load}
    >
      <View style={{ gap: space.lg }}>
        <View>
          <T v="h1" accessibilityRole="header">
            {tr.crew.tasksTitle}
          </T>
          {mine.length > 0 ? (
            <T v="small" muted>
              {tr.crew.tasksSub(mine.length, groups.todo.length + groups.in_progress.length)}
            </T>
          ) : null}
        </View>
        {mine.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {(Object.keys(groups) as Filter[]).map((k) => (
              <Chip
                key={k}
                label={tr.crew.filters[k]}
                on={filter === k}
                count={groups[k].length}
                onPress={() => setFilter(k)}
              />
            ))}
          </ScrollView>
        ) : null}
        {!loaded && loading ? (
          [0, 1, 2].map((i) => <Skeleton key={i} height={130} r={24} />)
        ) : visible.length === 0 ? (
          <Empty
            icon={error ? 'offline' : 'tasks'}
            title={error ? tr.crew.loadFailed : mine.length ? tr.crew.noTasks : tr.crew.freshTitle}
            body={error || (mine.length ? tr.crew.noTasksBody : tr.crew.freshSub)}
            action={error ? tr.common.retry : undefined}
            onAction={load}
          />
        ) : (
          visible.map((t) => (
            <TaskCard
              key={taskIdOf(t)}
              task={t}
              onPress={() => router.navigate(`/(crew)/task/${taskIdOf(t)}`)}
            />
          ))
        )}
      </View>
    </Screen>
  );
}
