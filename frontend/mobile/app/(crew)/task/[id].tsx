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
  Task,
} from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { BackHeader, Screen } from '@/ui/Screen';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Card, Group, Row, Skeleton } from '@/ui/blocks';
import { Icon, Press, T, haptic } from '@/ui/core';
import { TaskStatusTag } from '@/components/TaskCard';
import { useTheme } from '@/theme/theme';
import { brand, font, radius, space } from '@/theme/tokens';
import { formatDate, formatTime, useT } from '@/i18n';
import { isNotStarted } from '@/utils/tasks';

type PhotoItem = { uri: string; key: string; uploaded: boolean; removable?: boolean };

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Array.isArray(id) ? id[0] : id;
  const tr = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.user?.userId);
  const [task, setTask] = useState<Task | null>(null);
  const [reportPhotos, setReportPhotos] = useState<{ reportId: string; uri: string }[]>([]);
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
            return r.report?.photoUrl ? { reportId, uri: r.report.photoUrl } : null;
          } catch {
            return null;
          }
        }),
      );
      setReportPhotos(linked.filter((p): p is { reportId: string; uri: string } => p !== null));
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
  const crewCount = task
    ? new Set([...(task.crewIds ?? []), ...(task.crewLeadId ? [task.crewLeadId] : [])]).size
    : 0;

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
      const { data } = await tasksApi.getEvidenceUploadUrl(
        taskId,
        'image/jpeg',
        `evidence_${Date.now()}.jpg`,
      );
      await uploadToS3(data.url, shot.uri, 'image/jpeg');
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
    try {
      await tasksApi.updateStatus(taskId, 'in_progress');
      setTask((t) => (t ? { ...t, status: 'in_progress' } : t));
      haptic('success');
    } catch (err) {
      say(err);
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
    } catch (err) {
      setFinishState('idle');
      say(err);
    }
  }

  return (
    <Screen header={<BackHeader title={task?.title} />} refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <View style={{ gap: space.lg }}>
          <Skeleton height={40} width="50%" />
          <Skeleton height={160} r={24} />
          <Skeleton height={120} r={24} />
        </View>
      ) : !task ? (
        <Banner icon="danger" text={notice || tr.crew.notFound} />
      ) : (
        <View style={{ gap: space.xl }}>
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <TaskStatusTag task={task} />
              {task.dueAt ? (
                <T v="small" muted>
                  {tr.crew.due(
                    formatDate(tr, task.dueAt, { day: 'numeric', month: 'short', year: 'numeric' }),
                  )}
                </T>
              ) : null}
            </View>
            <T v="h1" accessibilityRole="header">
              {task.title}
            </T>
            {task.description ? (
              <T v="body" muted>
                {task.description}
              </T>
            ) : null}
          </View>

          {notice ? (
            <Banner
              icon={done ? 'checkCircle' : 'info'}
              text={notice}
              onPress={() => setNotice('')}
            />
          ) : null}

          {reportPhotos.length ? (
            <View style={{ gap: 8 }}>
              <T v="overline" muted>
                {tr.crew.citizenPhotos}
              </T>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {reportPhotos.map((p) => (
                  <Image
                    key={p.reportId}
                    source={{ uri: p.uri }}
                    style={styles.citizenPhoto}
                    accessibilityLabel={tr.crew.citizenPhotos}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}

          <Group>
            <Row
              icon="calendar"
              label={tr.crew.scheduled}
              value={`${formatDate(tr, task.scheduledAt)} · ${formatTime(tr, task.scheduledAt)}`}
              chevron={false}
            />
            {task.addresses?.[0] ? (
              <Row icon="pin" label={task.addresses[0]} chevron={false} />
            ) : null}
            {(task.reportIds ?? []).length ? (
              <Row
                icon="document"
                label={tr.crew.reports}
                value={tr.crew.reportsLinked(task.reportIds.length)}
                chevron={false}
              />
            ) : null}
            {crewCount ? (
              <Row
                icon="crew"
                label={tr.crew.crew}
                value={tr.crew.members(crewCount)}
                chevron={false}
              />
            ) : null}
            {task.notes ? <Row icon="edit" label={task.notes} chevron={false} /> : null}
          </Group>

          {task.crewRoster?.length ? (
            <Card style={{ gap: space.md }}>
              <T v="h2">{tr.crew.attendance}</T>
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
            </Card>
          ) : null}

          <Card style={{ gap: space.md }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'baseline',
              }}
            >
              <T v="h2">{tr.crew.evidence}</T>
              {uploaded.length ? (
                <T v="small" muted>
                  {tr.crew.evidenceCount(uploaded.length)}
                </T>
              ) : null}
            </View>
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
                {tr.crew.evidenceNeeded}
              </T>
            )}
            {canAct && isLead ? (
              <Button
                label={tr.crew.addPhoto}
                icon="camera"
                variant="tonal"
                onPress={openCamera}
                state={uploading ? 'loading' : 'idle'}
                full
              />
            ) : null}
          </Card>

          {canAct ? (
            isLead ? (
              <View style={{ gap: space.md }}>
                {isNotStarted(task) ? (
                  <Button label={tr.crew.start} icon="play" variant="tonal" onPress={start} full />
                ) : null}
                <Button
                  label={tr.crew.finish}
                  icon="checkCircle"
                  onPress={finish}
                  state={finishState}
                  disabled={uploaded.length === 0}
                  full
                />
              </View>
            ) : (
              <Banner text={tr.crew.leadOnly} />
            )
          ) : null}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  citizenPhoto: { width: 140, height: 105, borderRadius: radius.md },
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
