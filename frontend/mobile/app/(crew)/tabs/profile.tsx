import React, { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ProfileView } from '@/components/ProfileView';
import { tasksApi, Task } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useT } from '@/i18n';
import { isMine, onTimeRate } from '@/utils/tasks';

export default function CrewProfile() {
  const tr = useT();
  const userId = useAuthStore((s) => s.user?.userId ?? '');
  const [tasks, setTasks] = useState<Task[]>([]);

  useFocusEffect(
    useCallback(() => {
      tasksApi
        .getAll()
        .then(({ data }) => setTasks(data.tasks ?? []))
        .catch(() => {});
    }, []),
  );

  const mine = tasks.filter((t) => isMine(t, userId));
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
            : [tr.profile.tasksDone(done), rate === null ? '' : tr.profile.onTime(`${rate}%`)],
        sub: mine.length ? tr.crew.tasksSub(mine.length, mine.length - done) : tr.crew.profileFresh,
      }}
    />
  );
}
