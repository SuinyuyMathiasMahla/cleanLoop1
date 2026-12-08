import React, { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, tasksApi, Task } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { BrandHeader, Screen } from '@/ui/Screen';
import { Card, Empty, NumberTile, Skeleton } from '@/ui/blocks';
import { Icon, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { formatDate, useT } from '@/i18n';
import { isMine, onTimeRate, taskIdOf } from '@/utils/tasks';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Participant {
  id: string;
  name: string;
  isLead: boolean;
  isMe: boolean;
}

type RecordTask = Task & {
  evidencePhotos?: string[];
  completedAt?: string;
  updatedAt?: string;
  [k: string]: any;
};

/** id -> display name for every crew member we can look up (best effort). */
async function loadCrewDirectory(): Promise<Record<string, string>> {
  try {
    const { data } = await api.get<{ crew?: { crewId: string; name?: string; email?: string }[] }>(
      '/crew',
    );
    const directory: Record<string, string> = {};
    (data.crew ?? []).forEach((m) => {
      const label = m.name || m.email;
      if (m.crewId && label) directory[m.crewId] = label;
    });
    return directory;
  } catch {
    return {};
  }
}

function participantsOf(
  task: any,
  directory: Record<string, string>,
  me?: { userId: string; name: string } | null,
): Participant[] {
  const embedded: Record<string, string> = {};
  (task.crewMembers ?? []).forEach((m: any) => {
    const id = m.crewId ?? m.id ?? m.userId;
    if (id && m.name) embedded[id] = m.name;
  });

  const ids: string[] = Array.from(
    new Set([task.crewLeadId, ...(task.crewIds ?? [])].filter(Boolean)),
  );

  if (ids.length === 0 && Array.isArray(task.crewNames)) {
    return task.crewNames.map((name: string, i: number) => ({
      id: `name-${i}`,
      name,
      isLead: false,
      isMe: false,
    }));
  }

  return ids.map((id) => {
    const isMe = !!me && id === me.userId;
    return {
      id,
      isLead: id === task.crewLeadId,
      isMe,
      name: embedded[id] || directory[id] || (isMe ? me!.name : '') || '',
    };
  });
}

/* eslint-enable @typescript-eslint/no-explicit-any */

export default function CrewRecord() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const me = useAuthStore((s) => s.user);
  const [tasks, setTasks] = useState<RecordTask[]>([]);
  const [directory, setDirectory] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [{ data }, crewDirectory] = await Promise.all([tasksApi.getAll(), loadCrewDirectory()]);
      setDirectory(crewDirectory);
      const withPhotos = await Promise.all(
        (data.tasks ?? []).map(async (task: RecordTask) => {
          if (task.status !== 'completed' || !task.evidencePhotoKeys?.length) return task;
          try {
            const { data: evidence } = await tasksApi.getEvidencePhotos(task.taskId);
            return { ...task, evidencePhotos: evidence.photos.map((p) => p.url) };
          } catch {
            return task;
          }
        }),
      );
      setTasks(withPhotos);
    } catch {
      setError(true);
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

  const mine = tasks.filter((t) => isMine(t, me?.userId ?? ''));
  const finishedAt = (t: RecordTask) => new Date(t.completedAt ?? t.updatedAt ?? 0);
  const completed = mine
    .filter((t) => t.status === 'completed' && finishedAt(t) >= monthStart)
    .sort((a, b) => finishedAt(b).getTime() - finishedAt(a).getTime());
  const assigned = mine.filter((t) => new Date(t.scheduledAt) >= monthStart);
  const rate = onTimeRate(completed);

  return (
    <Screen
      withNav
      header={<BrandHeader onAvatar={() => router.navigate('/(crew)/tabs/profile')} />}
      refreshing={loading}
      onRefresh={load}
    >
      <View style={{ gap: space.xl }}>
        <View>
          <T v="h1" accessibilityRole="header">
            {tr.crew.recordTitle}
          </T>
          <T v="small" muted>
            {now.toLocaleDateString(tr.locale, { month: 'long', year: 'numeric' })}
          </T>
        </View>
        {completed.length > 0 || assigned.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <NumberTile tone="hero" value={completed.length} label={tr.crew.completed} />
            <NumberTile value={assigned.length} label={tr.crew.assigned} />
            <NumberTile value={rate === null ? '–' : `${rate}%`} label={tr.crew.onTime} />
          </View>
        ) : null}
        {!loaded && loading ? (
          <Skeleton height={160} r={24} />
        ) : error ? (
          <Empty
            icon="offline"
            title={tr.crew.loadFailed}
            body={tr.common.slow}
            action={tr.common.retry}
            onAction={load}
          />
        ) : completed.length === 0 ? (
          <Empty
            icon="medal"
            title={assigned.length ? tr.crew.recordEmpty : tr.crew.recordFresh}
            body={assigned.length ? undefined : tr.crew.recordFreshBody}
          />
        ) : (
          completed.map((task) => {
            const crew = participantsOf(task, directory, me);
            return (
              <Card
                key={taskIdOf(task)}
                onPress={() => router.navigate(`/(crew)/task/${taskIdOf(task)}`)}
                style={{ gap: 10 }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T v="title" style={{ flex: 1 }} numberOfLines={2}>
                    {task.title}
                  </T>
                  <T v="caption" muted>
                    {formatDate(
                      tr,
                      (task.completedAt ?? task.updatedAt ?? task.scheduledAt) as string,
                    )}
                  </T>
                </View>
                {crew.length ? (
                  <View style={styles.crew}>
                    {crew.map((m) => (
                      <View key={m.id} style={[styles.member, { backgroundColor: c.surface2 }]}>
                        <Icon name={m.isLead ? 'star' : 'user'} size={14} />
                        <T v="caption" numberOfLines={1}>
                          {m.name || tr.crew.member}
                          {m.isMe ? ` ${tr.crew.you}` : ''}
                        </T>
                      </View>
                    ))}
                  </View>
                ) : null}
                {task.evidencePhotos?.length ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {task.evidencePhotos.map((uri, i) => (
                      <Image key={`${taskIdOf(task)}-${i}`} source={{ uri }} style={styles.photo} />
                    ))}
                  </ScrollView>
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  crew: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 28,
    borderRadius: radius.pill,
    maxWidth: '100%',
  },
  photo: { width: 96, height: 96, borderRadius: radius.md },
});
