import React, { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { ProfileView } from '@/components/ProfileView';
import { useTaskStore } from '@/store/taskStore';
import { useCity } from '@/store/cityStore';
import { useT } from '@/i18n';
import { onTimeRate } from '@/utils/tasks';

export default function CrewProfile() {
  const tr = useT();
  const city = useCity();
  const { tasks: mine, fetchTasks } = useTaskStore();

  useFocusEffect(
    useCallback(() => {
      fetchTasks();
    }, [fetchTasks]),
  );

  const done = mine.filter((t) => t.status === 'completed').length;
  const rate = onTimeRate(mine);

  return (
    <ProfileView
      role="crew"
      since={tr.profile.crewSince}
      impact={{
        // No "0 tasks done" for a new crew member: the record starts with the first task.
        headline:
          done === 0
            ? tr.profile.crewFreshHeadline
            : rate === null
              ? tr.profile.tasksOnly(done)
              : [tr.profile.tasksDone(done), tr.profile.onTime(`${rate}%`)],
        share: done ? tr.profile.crewShare(done, city.name) : undefined,
        sub: mine.length ? tr.crew.tasksSub(mine.length, mine.length - done) : tr.crew.profileFresh,
      }}
    />
  );
}
