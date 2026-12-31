import React, { useCallback, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, tasksApi, Task } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useCurrentTask } from '@/store/taskStore';
import { Avatar } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { ThemeButton } from '@/ui/Switchers';
import { Cells } from '@/ui/Columns';
import { useGrid } from '@/ui/grid';
import { WorkDone } from '@/components/TaskCard';
import { IconButton } from '@/ui/Button';
import { Card, Empty, Skeleton } from '@/ui/blocks';
import { T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { formatDate, useT } from '@/i18n';
import { isMine, isOpen, onTimeRate, taskIdOf } from '@/utils/tasks';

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

/** Photos on a card before the rest become a count. */
const SHOWN = 2;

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
  const current = useCurrentTask();
  const { beside, columns, column } = useGrid();
  const [back, setBack] = useState(0);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() - back + 1, 1);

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
  const photoHeight = Math.round(column * 0.62);
  const finishedAt = (t: RecordTask) => new Date(t.completedAt ?? t.updatedAt ?? 0);
  const inMonth = (d: Date) => d >= monthStart && d < monthEnd;
  const completed = mine
    .filter((t) => t.status === 'completed' && inMonth(finishedAt(t)))
    .sort((a, b) => finishedAt(b).getTime() - finishedAt(a).getTime());
  // A task given this month and still open counts too; one finished late counts where it ended
  const open = mine.filter((t) => isOpen(t) && inMonth(new Date(t.scheduledAt)));
  const all = completed.length + open.length;
  const older = mine.some((t) => new Date(t.scheduledAt) < monthStart);
  const month = monthStart.toLocaleDateString(tr.locale, { month: 'long', year: 'numeric' });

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
        <View style={{ gap: space.md }}>
          <View style={styles.head}>
            <T
              v={all > 0 ? 'title' : 'h1'}
              muted={all > 0}
              accessibilityRole="header"
              style={{ flex: 1 }}
            >
              {all > 0 || back ? month : tr.crew.recordTitle}
            </T>
            {older || back > 0 ? (
              <>
                <IconButton
                  icon="chevronLeft"
                  label={tr.crew.prevMonth}
                  disabled={!older}
                  onPress={() => setBack((n) => n + 1)}
                />
                <IconButton
                  icon="chevronRight"
                  label={tr.crew.nextMonth}
                  disabled={back === 0}
                  onPress={() => setBack((n) => n - 1)}
                />
              </>
            ) : null}
          </View>
          {all > 0 ? (
            <WorkDone large done={completed.length} all={all} rate={onTimeRate(completed)} />
          ) : null}
        </View>
      }
    >
      {!loaded && loading ? (
        <Cells columns={columns}>
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} height={260} r={24} />
          ))}
        </Cells>
      ) : error ? (
        <Empty
          icon="offline"
          beside={beside}
          title={tr.crew.loadFailed}
          body={tr.common.slow}
          action={tr.common.retry}
          onAction={load}
        />
      ) : completed.length === 0 ? (
        <Empty
          icon="medal"
          beside={beside}
          title={back ? tr.crew.monthNone : open.length ? tr.crew.recordEmpty : tr.crew.recordFresh}
          body={back ? month : open.length ? undefined : tr.crew.recordFreshBody}
        />
      ) : (
        <View style={{ gap: space.md }}>
          <T v="h2" accessibilityRole="header">
            {tr.crew.finishedWork}
          </T>
          <Cells columns={columns}>
            {completed.map((task) => {
              const crew = participantsOf(task, directory, me)
                .map((m) => `${m.name || tr.crew.member}${m.isMe ? ` ${tr.crew.you}` : ''}`)
                .join(', ');
              const photos = task.evidencePhotos ?? [];
              return (
                <Card
                  key={taskIdOf(task)}
                  onPress={() => router.navigate(`/(crew)/task/${taskIdOf(task)}`)}
                  style={styles.work}
                >
                  {photos.length ? (
                    <View style={styles.photos}>
                      {photos.slice(0, SHOWN).map((uri, i) => (
                        <View key={uri} style={{ flex: 1 }}>
                          <Image
                            source={{ uri }}
                            style={{
                              height: photoHeight,
                              backgroundColor: c.surface2,
                            }}
                          />
                          {i === SHOWN - 1 && photos.length > SHOWN ? (
                            <View style={styles.more}>
                              <T v="label" color={brand.white}>
                                +{photos.length - SHOWN}
                              </T>
                            </View>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <View style={styles.words}>
                    <T v="title" numberOfLines={2}>
                      {task.title}
                    </T>
                    <T v="small" muted numberOfLines={2}>
                      {[formatDate(tr, finishedAt(task).toISOString()), crew]
                        .filter(Boolean)
                        .join(' · ')}
                    </T>
                  </View>
                </Card>
              );
            })}
          </Cells>
        </View>
      )}
    </FieldPage>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  work: { padding: 8, flexGrow: 1 },
  photos: { flexDirection: 'row', gap: 2, borderRadius: radius.md, overflow: 'hidden' },
  words: { gap: 4, paddingHorizontal: space.sm, paddingTop: space.md, paddingBottom: space.sm },
  more: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    paddingHorizontal: 10,
    height: 28,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(12,24,16,0.78)',
  },
});
