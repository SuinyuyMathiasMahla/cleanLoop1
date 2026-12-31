import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import {
  tasksApi,
  reportsApi,
  uploadToS3,
  getApiErrorMessage,
  AuthExpiredError,
  Report,
  Task,
} from '@/services/api';
import { photoToSend } from '@/services/photos';
import { useAuthStore } from '@/store/authStore';
import { useTaskStore } from '@/store/taskStore';
import { BackHeader } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { Cells, WithPicture } from '@/ui/Columns';
import { useGrid } from '@/ui/grid';
import { SayField } from '@/components/home';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Card, PhotoRow, Skeleton } from '@/ui/blocks';
import { Icon, IconName, Press, T, haptic } from '@/ui/core';
import { TaskStatusTag } from '@/components/TaskCard';
import { useTheme } from '@/theme/theme';
import { brand, font, radius, space } from '@/theme/tokens';
import { formatDate, formatTime, useT } from '@/i18n';
import { openInMaps } from '@/utils/links';
import { reportPhotos } from '@/utils/reports';
import { isNotStarted } from '@/utils/tasks';
import { Said } from '@/components/reports';

type PhotoItem = { uri: string; key: string; uploaded: boolean; removable?: boolean };

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Array.isArray(id) ? id[0] : id;
  const tr = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { beside, wide } = useGrid();
  const userId = useAuthStore((s) => s.user?.userId);
  const [task, setTask] = useState<Task | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [finishState, setFinishState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<Record<string, boolean>>({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [notice, setNotice] = useState('');
  const [starting, setStarting] = useState(false);
  const fetchTasks = useTaskStore((s) => s.fetchTasks);
  const cam = useRef<CameraView>(null);

  const say = (err: unknown) => {
    if (!(err instanceof AuthExpiredError)) setNotice(getApiErrorMessage(err));
  };

  const loadTask = useCallback(async () => {
    try {
      const { data } = await tasksApi.getById(taskId);
      const t = ((data as { task?: Task }).task ?? data) as Task;
      setTask(t);
      setAttendance(
        Object.fromEntries((t.companionAttendance ?? []).map((a) => [a.userId, a.present])),
      );
      const linked = await Promise.all(
        (t.reportIds ?? []).map(async (reportId) => {
          try {
            const { data: r } = await reportsApi.getById(reportId);
            return r.report ?? null;
          } catch {
            return null;
          }
        }),
      );
      setReports(linked.filter((r): r is Report => r !== null));
      if ((t.evidencePhotoKeys ?? []).length > 0) {
        try {
          const { data: ev } = await tasksApi.getEvidencePhotos(taskId);
          setPhotos((ev.photos ?? []).map((p) => ({ uri: p.url, key: p.key, uploaded: true })));
        } catch {
          // Evidence thumbnails are optional on load.
        }
      }
    } catch (err) {
      say(err);
    }
    // say only formats the error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadTask();
      setLoading(false);
    })();
  }, [loadTask]);

  async function refresh() {
    setRefreshing(true);
    await loadTask();
    setRefreshing(false);
  }

  const isLead = !!task && userId === task.crewLeadId;
  const done = task?.status === 'completed';
  const canAct = !!task && !done && task.status !== 'cancelled';
  const uploaded = photos.filter((p) => p.uploaded);
  const companions = (task?.crewRoster ?? []).filter((m) => !m.isLead);
  const lead = (task?.crewRoster ?? []).find((m) => m.isLead);
  const started = !!task && !isNotStarted(task);
  const sitePhotos = reports.flatMap(reportPhotos);
  const site = reports.find((r) => r.lat != null && Number.isFinite(Number(r.lat)));
  const marked = companions.every((m) => typeof attendance[m.userId] === 'boolean');
  const missing = !started
    ? ''
    : uploaded.length === 0
      ? tr.crew.finishPhotos
      : marked
        ? ''
        : tr.crew.finishPeople;

  async function openCamera() {
    if (!isLead) return setNotice(tr.crew.leadOnly);
    let granted = permission?.granted ?? false;
    if (!granted) granted = (await requestPermission()).granted;
    if (!granted) return setNotice(tr.report.cameraWhy);
    setCameraReady(false);
    setCameraOpen(true);
  }

  async function capture() {
    if (!cam.current || !cameraReady || uploading || !task) return;
    setUploading(true);
    try {
      const shot = await cam.current.takePictureAsync({ quality: 0.8 });
      if (!shot?.uri) return;
      const { uri, contentType } = await photoToSend(shot.uri);
      const { data } = await tasksApi.getEvidenceUploadUrl(
        taskId,
        contentType,
        `evidence_${Date.now()}.${contentType === 'image/png' ? 'png' : 'jpg'}`,
      );
      await uploadToS3(data.url, uri, contentType);
      setPhotos((list) =>
        list.some((p) => p.key === data.key)
          ? list
          : [...list, { uri: shot.uri, key: data.key, uploaded: true, removable: true }],
      );
      haptic('success');
      setCameraOpen(false);
    } catch (err) {
      say(err);
      setCameraOpen(false);
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto(p: PhotoItem) {
    if (!isLead || !p.removable || deleting) return;
    setDeleting(p.key);
    try {
      await tasksApi.deleteEvidencePhoto(taskId, p.key);
      setPhotos((list) => list.filter((x) => x.key !== p.key));
    } catch (err) {
      say(err);
    } finally {
      setDeleting(null);
    }
  }

  async function start() {
    setStarting(true);
    try {
      await tasksApi.updateStatus(taskId, 'in_progress');
      setTask((t) => (t ? { ...t, status: 'in_progress' } : t));
      fetchTasks();
      haptic('success');
    } catch (err) {
      say(err);
    } finally {
      setStarting(false);
    }
  }

  async function finish() {
    if (!task) return;
    if (!isLead) return setNotice(tr.crew.leadOnly);
    const keys = uploaded.map((p) => p.key);
    if (keys.length === 0) {
      haptic('error');
      return setNotice(tr.crew.evidenceNeeded);
    }
    const ids = (task.crewIds ?? []).filter((x) => x !== task.crewLeadId);
    if (ids.some((x) => typeof attendance[x] !== 'boolean')) {
      haptic('error');
      return setNotice(tr.crew.attendanceNeeded);
    }
    const entries = ids.map((x) => ({ userId: x, present: attendance[x] }));
    setNotice('');
    setFinishState('loading');
    try {
      await tasksApi.updateStatus(taskId, 'completed', keys, entries);
      setFinishState('done');
      setTask((t) =>
        t
          ? {
              ...t,
              status: 'completed',
              evidencePhotoKeys: keys,
              companionAttendance: entries.map((e) => ({
                ...e,
                name: t.crewRoster?.find((m) => m.userId === e.userId)?.name ?? '',
                markedAt: new Date().toISOString(),
              })),
            }
          : t,
      );
      setNotice(tr.crew.finished);
      fetchTasks();
    } catch (err) {
      setFinishState('idle');
      say(err);
    }
  }

  return (
    <FieldPage
      header={<BackHeader />}
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        canAct && isLead ? (
          <View style={beside ? styles.footBeside : { gap: space.sm }}>
            {missing ? (
              <T v="small" muted center={!beside}>
                {missing}
              </T>
            ) : null}
            {started ? (
              <Button
                label={tr.crew.finish}
                icon="checkCircle"
                onPress={finish}
                state={finishState}
                disabled={uploaded.length === 0}
                full={!beside}
              />
            ) : (
              <Button
                label={tr.crew.start}
                icon="play"
                onPress={start}
                state={starting ? 'loading' : 'idle'}
                full={!beside}
              />
            )}
          </View>
        ) : undefined
      }
      field={
        loading ? (
          <View style={{ gap: space.lg }}>
            <Skeleton height={40} width="60%" />
            <Skeleton height={200} r={24} />
          </View>
        ) : !task ? (
          <SayField
            title={tr.crew.missing}
            body={notice || tr.crew.notFound}
            action={tr.common.retry}
            onAction={refresh}
          />
        ) : (
          <WithPicture
            picture={
              sitePhotos.length
                ? (width) => (
                    <PhotoRow
                      uris={sitePhotos}
                      label={tr.crew.citizenPhotos}
                      height={beside ? 280 : 200}
                      within={beside ? width : undefined}
                    />
                  )
                : undefined
            }
          >
            <View style={{ gap: 10 }}>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
              >
                <TaskStatusTag task={task} />
                <T v="small" muted>
                  {task.dueAt
                    ? tr.crew.due(
                        formatDate(tr, task.dueAt, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        }),
                      )
                    : `${formatDate(tr, task.scheduledAt)} · ${formatTime(tr, task.scheduledAt)}`}
                </T>
              </View>
              <T v={beside ? 'display' : 'h1'} accessibilityRole="header">
                {task.title}
              </T>
              {task.description && !task.addresses?.includes(task.description) ? (
                <T v="body" muted>
                  {task.description}
                </T>
              ) : null}
              {task.notes ? <Said>{task.notes}</Said> : null}
            </View>
          </WithPicture>
        )
      }
    >
      {loading || !task ? null : (
        <View style={{ gap: space.xl }}>
          {notice ? (
            <Banner
              icon={done ? 'checkCircle' : 'info'}
              text={notice}
              onPress={() => setNotice('')}
            />
          ) : null}
          {canAct && !isLead ? <Banner text={tr.crew.leadOnly} /> : null}

          <View style={{ gap: space.md }}>
            <T v="h2" accessibilityRole="header">
              {tr.crew.todo}
            </T>

            <Cells columns={wide ? (companions.length ? 3 : 2) : 1}>
              <TodoCard icon="pin" title={tr.crew.stepStart} done={started}>
                {task.addresses?.map((a) => (
                  <T key={a} v="body">
                    {a}
                  </T>
                ))}
                <T v="small" muted>
                  {started ? tr.crew.stepStarted : tr.crew.stepStartBody}
                </T>
                {site && !done ? (
                  <Button
                    label={tr.detail.openMaps}
                    icon="map"
                    variant="tonal"
                    onPress={() => openInMaps(Number(site.lat), Number(site.lng))}
                    full
                  />
                ) : null}
              </TodoCard>

              <TodoCard
                icon="camera"
                title={tr.crew.evidence}
                done={uploaded.length > 0}
                side={uploaded.length ? tr.crew.evidenceCount(uploaded.length) : undefined}
              >
                {photos.length ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10 }}
                  >
                    {photos.map((p) => (
                      <View key={p.key}>
                        <Image source={{ uri: p.uri }} style={styles.evidence} />
                        {canAct && isLead && p.removable ? (
                          <View style={styles.remove}>
                            {deleting === p.key ? (
                              <ActivityIndicator color={brand.white} />
                            ) : (
                              <IconButton
                                icon="trash"
                                label={tr.crew.deletePhoto}
                                variant="glass"
                                size={36}
                                onPress={() => removePhoto(p)}
                              />
                            )}
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <T v="small" muted>
                    {started ? tr.crew.evidenceNeeded : tr.crew.photosLater}
                  </T>
                )}
                {canAct && isLead && started ? (
                  <Button
                    label={tr.crew.addPhoto}
                    icon="camera"
                    variant="tonal"
                    onPress={openCamera}
                    state={uploading ? 'loading' : 'idle'}
                    full
                  />
                ) : null}
              </TodoCard>

              {companions.length ? (
                <TodoCard icon="crew" title={tr.crew.attendance} done={done || marked}>
                  <T v="small" muted>
                    {done
                      ? tr.crew.attendanceDone
                      : isLead
                        ? tr.crew.attendanceLead
                        : tr.crew.attendanceOther}
                  </T>
                  {lead ? (
                    <View style={styles.person}>
                      <Icon name="star" size={18} />
                      <T v="label" style={{ flex: 1 }}>
                        {lead.name}
                      </T>
                      <T v="caption" muted>
                        {tr.crew.lead}
                      </T>
                    </View>
                  ) : null}
                  {companions.map((m) => {
                    const recorded = (task.companionAttendance ?? []).find(
                      (a) => a.userId === m.userId,
                    );
                    const value = done ? recorded?.present : attendance[m.userId];
                    return (
                      <View key={m.userId} style={styles.person}>
                        <Icon name="user" size={18} />
                        <T v="label" style={{ flex: 1 }} numberOfLines={1}>
                          {m.name}
                        </T>
                        {isLead && canAct ? (
                          <View style={[styles.pa, { backgroundColor: c.bg }]}>
                            {([true, false] as const).map((v) => (
                              <Press
                                key={String(v)}
                                onPress={() => setAttendance((a) => ({ ...a, [m.userId]: v }))}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: value === v }}
                                accessibilityLabel={`${m.name}, ${v ? tr.crew.present : tr.crew.absent}`}
                                style={[
                                  styles.paBtn,
                                  value === v && { backgroundColor: v ? c.primary : c.surface2 },
                                ]}
                              >
                                <T
                                  v="caption"
                                  color={value === v && v ? c.onPrimary : c.ink}
                                  style={{ fontFamily: font.semibold }}
                                >
                                  {v ? tr.crew.present : tr.crew.absent}
                                </T>
                              </Press>
                            ))}
                          </View>
                        ) : (
                          <T v="caption" muted>
                            {value === true
                              ? tr.crew.present
                              : value === false
                                ? tr.crew.absent
                                : tr.crew.notRecorded}
                          </T>
                        )}
                      </View>
                    );
                  })}
                </TodoCard>
              ) : null}
            </Cells>
          </View>
        </View>
      )}

      <Modal
        visible={cameraOpen}
        animationType="slide"
        onRequestClose={() => !uploading && setCameraOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: brand.black }}>
          <StatusBar barStyle="light-content" />
          <CameraView
            ref={cam}
            style={StyleSheet.absoluteFill}
            facing="back"
            mode="picture"
            onCameraReady={() => setCameraReady(true)}
          />
          <View style={{ position: 'absolute', top: insets.top + 10, left: 16 }}>
            <IconButton
              icon="chevronLeft"
              label={tr.common.close}
              variant="glass"
              onPress={() => !uploading && setCameraOpen(false)}
            />
          </View>
          <View style={[styles.camBottom, { paddingBottom: insets.bottom + 28 }]}>
            <T v="label" color={brand.white} center>
              {uploading ? tr.crew.uploading : tr.crew.cameraHint}
            </T>
            <Press
              onPress={capture}
              disabled={!cameraReady || uploading}
              strength="medium"
              scaleTo={0.9}
              accessibilityRole="button"
              accessibilityLabel={tr.report.shutter}
              style={styles.shutter}
            >
              {uploading ? (
                <ActivityIndicator color={brand.forest} />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </Press>
          </View>
        </View>
      </Modal>
    </FieldPage>
  );
}

/** One thing to do on site: its icon turns into a check when it is done. */
function TodoCard({
  icon,
  title,
  done,
  side,
  children,
}: {
  icon: IconName;
  title: string;
  done?: boolean;
  side?: string;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <Card style={{ gap: space.md, flexGrow: 1 }}>
      <View style={styles.person}>
        <View style={[styles.dot, { backgroundColor: done ? c.primary : c.avatar }]}>
          <Icon name={done ? 'check' : icon} size={20} color={done ? c.onPrimary : c.onAvatar} />
        </View>
        <T v="title" style={{ flex: 1 }}>
          {title}
        </T>
        {side ? (
          <T v="small" muted>
            {side}
          </T>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  footBeside: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space.lg,
  },
  dot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  pa: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, gap: 2 },
  paBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  evidence: { width: 120, height: 120, borderRadius: radius.md },
  remove: { position: 'absolute', top: 6, right: 6 },
  camBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
  },
  shutter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 5,
    borderColor: brand.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: brand.white },
});
