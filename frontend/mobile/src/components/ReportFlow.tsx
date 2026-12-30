import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCurrentLocation } from '@/services/location';
import { getApiErrorMessage } from '@/services/api';
import { uploadReportPhoto, useReportStore } from '@/store/reportStore';
import { isRetryable, useOutboxStore } from '@/store/outboxStore';
import { useGuestReportStore } from '@/store/guestReportStore';
import { BackHeader, Screen } from '@/ui/Screen';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Card, Chip } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Icon, IconName, Press, T, haptic } from '@/ui/core';
import { StepThread } from './reports';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { randomKey } from '@/utils/randomKey';

type Kind = 'overflow_bin' | 'illegal_dumping';
type Step = 'camera' | 'compose' | 'done';
type PhotoState = 'idle' | 'sending' | 'sent' | 'waiting';
interface Place {
  latitude: number;
  longitude: number;
  address: string;
}

const NOTE_MAX = 500;

/**
 * Reporting in two taps: take the photo, say what it is, send. The photo starts uploading
 * as soon as its type is chosen, so sending is quick by the time a note is typed. Citizens
 * and guests share it; guests may add a name and phone and get a report code at the end.
 */
export function ReportFlow({
  guest,
  onExit,
  onFollow,
  onStatus,
}: {
  guest?: boolean;
  onExit: () => void;
  onFollow?: (reportId?: string) => void;
  onStatus?: (reportId?: string) => void;
}) {
  const tr = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { submitReport, submitGuestReport, isSubmitting } = useReportStore();
  const [permission, requestPermission] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [step, setStep] = useState<Step>('camera');
  const [photo, setPhoto] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [contact, setContact] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState<string | undefined>();
  const [sentAt, setSentAt] = useState('');
  // Saved on the phone because there was no connection; it sends itself later
  const [queued, setQueued] = useState(false);
  const [sendState, setSendState] = useState<'idle' | 'loading' | 'done'>('idle');
  const { style: shakeStyle, shake } = useShake();
  // One key per report: every try, and the outbox after it, sends the same one
  const [clientKey, setClientKey] = useState(randomKey);
  const upload = useRef<Promise<string | undefined> | null>(null);
  const [photoState, setPhotoState] = useState<PhotoState>('idle');

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      setPlace(await getCurrentLocation());
    } catch {
      setPlace(null);
    } finally {
      setLocating(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setActive(true);
      locate();
      return () => {
        setActive(false);
        setReady(false);
      };
    }, [locate]),
  );

  useEffect(() => {
    if (sendState !== 'done') return;
    const timer = setTimeout(() => setStep('done'), 650);
    return () => clearTimeout(timer);
  }, [sendState]);

  function dropUpload() {
    upload.current = null;
    setPhotoState('idle');
  }

  function reset() {
    setClientKey(randomKey());
    dropUpload();
    setPhoto(null);
    setKind(null);
    setDetails([]);
    setNote('');
    setError('');
    setSentId(undefined);
    setQueued(false);
    setSendState('idle');
    setReady(false);
    setStep('camera');
  }

  async function capture() {
    if (!cam.current || !ready || capturing) return;
    setCapturing(true);
    try {
      const shot = await cam.current.takePictureAsync({ quality: 0.7 });
      if (shot?.uri) {
        dropUpload();
        setPhoto(shot.uri);
        haptic('medium');
        setError('');
        setStep('compose');
        // Retaken after the type was chosen: the new photo can go straight away
        if (kind) startUpload(shot.uri);
      }
    } catch {
      setError(tr.common.error);
    } finally {
      setCapturing(false);
    }
  }

  function startUpload(uri: string) {
    setPhotoState('sending');
    const sending = uploadReportPhoto(uri, guest).then(
      (key) => {
        if (upload.current === sending) setPhotoState('sent');
        return key;
      },
      () => {
        // No signal: sending the report tries again, and the outbox after that
        if (upload.current === sending) setPhotoState('waiting');
        return undefined;
      },
    );
    upload.current = sending;
  }

  function choose(k: Kind) {
    setKind(k);
    setError('');
    if (photo && !upload.current) startUpload(photo);
  }

  async function send() {
    if (!photo) return setError(tr.report.photoNeeded);
    if (!kind) {
      shake();
      return setError(tr.report.kindNeeded);
    }
    if (!place) {
      shake();
      setError(tr.report.placeNeeded);
      locate();
      return;
    }
    setError('');
    setSendState('loading');
    const payload = {
      type: kind,
      latitude: place.latitude,
      longitude: place.longitude,
      address: place.address,
      description:
        [details.join(', '), note.trim()].filter(Boolean).join('. ').slice(0, NOTE_MAX) ||
        undefined,
      photo,
      guestName: name.trim() || undefined,
      guestPhone: phone.trim() || undefined,
      clientKey,
    };
    try {
      const withPhoto = { ...payload, photoKey: await upload.current };
      const id = guest ? await submitGuestReport(withPhoto) : await submitReport(withPhoto);
      if (guest && id)
        useGuestReportStore.getState().remember({ code: id, address: place.address, type: kind });
      setSentId(id);
      setSentAt(new Date().toISOString());
      setSendState('done');
    } catch (err) {
      if (isRetryable(err)) {
        try {
          const { photo: shot, ...rest } = payload;
          await useOutboxStore.getState().add(guest ? 'guest' : 'citizen', rest, shot);
          setQueued(true);
          setSendState('done');
          return;
        } catch {
          // Could not even save it on the phone: fall through and say it failed
        }
      }
      setSendState('idle');
      shake();
      setError(`${tr.report.failed}. ${getApiErrorMessage(err)}`);
    }
  }

  const placeChip = (
    <View style={styles.place} accessibilityLiveRegion="polite">
      {locating ? (
        <ActivityIndicator size="small" color={brand.forest} />
      ) : (
        <Icon name={place ? 'pinOn' : 'pin'} size={18} color={brand.black} />
      )}
      <T v="label" color={brand.black} numberOfLines={1} style={{ flexShrink: 1 }}>
        {locating ? tr.report.locating : place ? place.address : tr.report.noPlace}
      </T>
      {!locating && !place ? (
        <Press
          onPress={locate}
          accessibilityRole="button"
          accessibilityLabel={tr.report.retryPlace}
          style={{ padding: 4, borderRadius: 12 }}
        >
          <Icon name="refresh" size={18} color={brand.black} />
        </Press>
      ) : null}
    </View>
  );

  // ---------- 1. Full-screen live camera ----------
  if (step === 'camera') {
    if (!permission) return <View style={{ flex: 1, backgroundColor: brand.black }} />;
    if (!permission.granted) {
      return (
        <Screen
          header={<BackHeader onBack={onExit} />}
          footer={
            <Button label={tr.report.allowCamera} icon="camera" onPress={requestPermission} full />
          }
        >
          <View style={{ gap: space.lg, paddingTop: space.xxl }}>
            <View style={[styles.bigIcon, { backgroundColor: c.surface }]}>
              <Icon name="cameraLine" size={40} />
            </View>
            <T v="h1" accessibilityRole="header">
              {tr.report.cameraNeeded}
            </T>
            <T v="body" muted>
              {tr.report.cameraWhy}
            </T>
          </View>
        </Screen>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: brand.black }}>
        <StatusBar barStyle="light-content" />
        {active ? (
          <CameraView
            ref={cam}
            style={StyleSheet.absoluteFill}
            facing="back"
            onCameraReady={() => setReady(true)}
          />
        ) : null}
        <View style={[styles.camTop, { paddingTop: insets.top + 10 }]}>
          <IconButton icon="chevronLeft" label={tr.common.back} variant="glass" onPress={onExit} />
          {placeChip}
        </View>
        <View style={[styles.camBottom, { paddingBottom: insets.bottom + 28 }]}>
          {error ? <Banner text={error} /> : null}
          <View style={styles.aim}>
            <T v="label" color={brand.white} center>
              {tr.report.aim}
            </T>
          </View>
          <Press
            onPress={capture}
            disabled={!ready || capturing}
            strength="medium"
            scaleTo={0.9}
            accessibilityRole="button"
            accessibilityLabel={tr.report.shutter}
            style={styles.shutter}
          >
            {capturing ? (
              <ActivityIndicator color={brand.white} />
            ) : (
              <View style={styles.shutterInner} />
            )}
          </Press>
        </View>
      </View>
    );
  }

  const photoHeight = Math.max(150, Math.min(300, Math.round(height * 0.27)));

  // ---------- 3. Sent ----------
  if (step === 'done') {
    return (
      <Screen
        header={
          <View style={styles.bar}>
            <IconButton icon="close" label={tr.common.close} variant="plain" onPress={onExit} />
          </View>
        }
        footer={
          <View style={{ gap: space.sm, paddingTop: space.md }}>
            {queued ? null : (
              <Button
                label={guest ? tr.report.checkStatus : tr.report.follow}
                icon="arrowRight"
                onPress={() => (guest ? onStatus?.(sentId) : onFollow?.(sentId))}
                full
              />
            )}
            <Button label={tr.report.another} icon="camera" variant="tonal" onPress={reset} full />
          </View>
        }
      >
        <View style={{ gap: space.xl }}>
          <View style={styles.sentRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <T v="display" accessibilityRole="header" accessibilityLiveRegion="polite">
                {queued ? tr.outbox.savedTitle : tr.report.sentTitle}
              </T>
              <T v="body" muted>
                {queued
                  ? guest
                    ? tr.outbox.savedBodyGuest
                    : tr.outbox.savedBody
                  : tr.report.sentBody}
              </T>
            </View>
            {photo ? <Image source={{ uri: photo }} style={styles.sentPhoto} /> : null}
          </View>
          {guest && sentId ? (
            <Card tone="hero">
              <T v="small" color={c.onHero}>
                {tr.report.code}
              </T>
              <T v="display" color={c.onHero} selectable style={{ marginTop: 6, letterSpacing: 2 }}>
                {sentId}
              </T>
              <T v="small" color={c.onHero} style={{ marginTop: 8, opacity: 0.88 }}>
                {tr.report.codeBody} {tr.report.keptHere}
              </T>
            </Card>
          ) : null}
          {queued ? null : (
            <View style={{ gap: space.lg }}>
              <T v="h2" accessibilityRole="header">
                {tr.report.next}
              </T>
              <StepThread
                guest={guest}
                status="pending"
                steps={{ reported: sentAt, assigned: null, onSite: null, cleaned: null }}
              />
            </View>
          )}
        </View>
      </Screen>
    );
  }

  // ---------- 2. What it is, and an optional note ----------
  const kinds: { key: Kind; label: string; hint: string; icon: IconName }[] = [
    { key: 'overflow_bin', label: tr.types.overflow, hint: tr.types.overflowHint, icon: 'bin' },
    { key: 'illegal_dumping', label: tr.types.dumping, hint: tr.types.dumpingHint, icon: 'dump' },
  ];
  const photoSays: { icon: IconName; text: string } | null = {
    idle: null,
    sending: { icon: 'upload' as const, text: tr.report.photoSending },
    sent: { icon: 'check' as const, text: tr.report.photoSent },
    waiting: { icon: 'offline' as const, text: tr.report.photoWaiting },
  }[photoState];

  return (
    <Screen
      header={<BackHeader title={tr.report.title} onBack={() => setStep('camera')} />}
      footer={
        <Animated.View style={[{ gap: space.sm, paddingTop: space.md }, shakeStyle]}>
          {error ? <Banner icon="danger" text={error} /> : null}
          <Button
            label={tr.report.send}
            icon="send"
            onPress={send}
            state={sendState}
            disabled={isSubmitting && sendState === 'idle'}
            full
          />
        </Animated.View>
      }
    >
      <View style={{ gap: space.lg }}>
        {photo ? (
          <View>
            <Image
              source={{ uri: photo }}
              style={[styles.photo, { height: photoHeight }]}
              accessibilityLabel={tr.report.title}
            />
            <View style={styles.photoTop}>
              {photoSays ? (
                <View style={styles.photoState} accessibilityLiveRegion="polite">
                  <Icon name={photoSays.icon} size={16} color={brand.white} />
                  <T v="caption" color={brand.white}>
                    {photoSays.text}
                  </T>
                </View>
              ) : (
                <View />
              )}
              <Button
                label={tr.report.retake}
                icon="refresh"
                variant="light"
                small
                onPress={() => setStep('camera')}
              />
            </View>
            <View style={styles.photoPlace}>{placeChip}</View>
          </View>
        ) : null}

        <T v="h1" accessibilityRole="header">
          {tr.report.whatQ}
        </T>
        <View style={styles.kinds} accessibilityRole="radiogroup">
          {kinds.map((k) => {
            const on = k.key === kind;
            return (
              <Press
                key={k.key}
                onPress={() => choose(k.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${k.label}. ${k.hint}`}
                style={[
                  styles.kind,
                  {
                    backgroundColor: on ? c.tonal : c.surface,
                    borderColor: on ? c.primary : c.surface,
                  },
                ]}
              >
                <View style={styles.kindTop}>
                  <Icon name={k.icon} size={28} />
                  {on ? <Icon name="checkCircleOn" size={24} color={c.primary} /> : null}
                </View>
                <T v="title">{k.label}</T>
                <T v="caption" muted>
                  {k.hint}
                </T>
              </Press>
            );
          })}
        </View>

        <View style={{ gap: space.sm }}>
          <T v="label" muted>
            {tr.report.quickLabel} ({tr.common.optional})
          </T>
          <View style={styles.quick}>
            {tr.report.quick.map((q) => (
              <Chip
                key={q}
                label={q}
                on={details.includes(q)}
                onPress={() =>
                  setDetails((d) => (d.includes(q) ? d.filter((x) => x !== q) : [...d, q]))
                }
              />
            ))}
          </View>
        </View>
        <Field
          label={tr.report.note}
          value={note}
          onChangeText={setNote}
          placeholder={tr.report.notePlaceholder}
          maxLength={NOTE_MAX}
          icon="edit"
        />
        {guest ? (
          contact ? (
            <View style={{ gap: space.md }}>
              <Field
                label={tr.report.yourName}
                value={name}
                onChangeText={setName}
                autoComplete="name"
                icon="user"
              />
              <Field
                label={tr.report.yourPhone}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
                icon="phone"
                help={tr.report.guestNote}
              />
            </View>
          ) : (
            <Button
              label={tr.report.contact}
              icon="phone"
              variant="tonal"
              onPress={() => setContact(true)}
              full
            />
          )
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { height: 64, flexDirection: 'row', alignItems: 'center' },
  bigIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  place: {
    flexShrink: 1,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: brand.white,
  },
  camBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
  },
  aim: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.55)',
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
  photo: { width: '100%', borderRadius: radius.card, backgroundColor: brand.forest },
  photoTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  photoState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(12,24,16,0.78)',
  },
  photoPlace: { position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row' },
  kinds: { flexDirection: 'row', gap: space.md },
  kind: { flex: 1, minHeight: 128, padding: 14, gap: 2, borderRadius: radius.card, borderWidth: 2 },
  kindTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sentRow: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  sentPhoto: { width: 96, height: 96, borderRadius: radius.card, backgroundColor: brand.forest },
});
