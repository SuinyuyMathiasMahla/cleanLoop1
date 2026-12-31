import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Task } from '@/services/api';
import { useCurrentTask, useTaskStore } from '@/store/taskStore';
import { Avatar } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { ThemeButton } from '@/ui/Switchers';
import { Cells } from '@/ui/Columns';
import { useGrid } from '@/ui/grid';
import { Chip, Empty, Skeleton } from '@/ui/blocks';
import { T } from '@/ui/core';
import { TaskCard } from '@/components/TaskCard';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { isNotStarted, isOpen, sortBySchedule, taskIdOf } from '@/utils/tasks';

type Filter = 'all' | 'todo' | 'in_progress' | 'done';

export default function TasksList() {
  const router = useRouter();
  const tr = useT();
  const { tasks: mine, isLoading: loading, loaded, error, fetchTasks: load } = useTaskStore();
  const current = useCurrentTask();
  const { gutter, beside, rows } = useGrid();
  const [filter, setFilter] = useState<Filter>('all');

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const groups: Record<Filter, Task[]> = {
    all: mine,
    todo: mine.filter(isNotStarted),
    in_progress: mine.filter((t) => t.status === 'in_progress'),
    done: mine.filter((t) => !isOpen(t)),
  };
  const visible = sortBySchedule(groups[filter]);

  return (
    <FieldPage
      withNav
      withBar={!!current}
      actions={
        <>
          <ThemeButton />
          <Avatar onPress={() => router.navigate('/(crew)/tabs/profile')} />
        </>
      }
      refreshing={loading}
      onRefresh={load}
      field={
        <View style={{ gap: 4 }}>
          <T v="h1" accessibilityRole="header">
            {tr.crew.tasksTitle}
          </T>
          {mine.length > 0 ? (
            <T v="body" muted>
              {tr.crew.tasksSub(mine.length, groups.todo.length + groups.in_progress.length)}
            </T>
          ) : null}
        </View>
      }
    >
      <View style={{ gap: space.lg }}>
        {mine.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}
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
          <Cells>
            {Array.from({ length: rows * 2 }, (_, i) => (
              <Skeleton key={i} height={130} r={24} />
            ))}
          </Cells>
        ) : visible.length === 0 ? (
          <Empty
            beside={beside}
            icon={error ? 'offline' : 'tasks'}
            title={error ? tr.crew.loadFailed : mine.length ? tr.crew.noTasks : tr.crew.freshTitle}
            body={error || (mine.length ? tr.crew.noTasksBody : tr.crew.freshSub)}
            action={error ? tr.common.retry : mine.length ? tr.crew.showAll : undefined}
            onAction={error ? load : () => setFilter('all')}
          />
        ) : (
          <Cells>
            {visible.map((t) => (
              <TaskCard
                key={taskIdOf(t)}
                task={t}
                onPress={() => router.navigate(`/(crew)/task/${taskIdOf(t)}`)}
              />
            ))}
          </Cells>
        )}
      </View>
    </FieldPage>
  );
}
