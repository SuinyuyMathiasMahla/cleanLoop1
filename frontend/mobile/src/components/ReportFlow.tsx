import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCurrentLocation } from '@/services/location';
import { getApiErrorMessage } from '@/services/api';
import { useReportStore } from '@/store/reportStore';
import { isRetryable, useOutboxStore } from '@/store/outboxStore';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Card } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Icon, IconName, Press, T, haptic } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { brand, maxContentWidth, radius, space } from '@/theme/tokens';
import { useT } from '@/i18n';
import { randomKey } from '@/utils/randomKey';

type Kind = 'overflow_bin' | 'illegal_dumping';
type Step = 'camera' | 'type' | 'send' | 'done';
interface Place {
  latitude: number;
  longitude: number;
  address: string;
}

/**
 * Reporting in four parts: live camera, what was seen, ready to send, sent. Citizens and
 * guests share it; guests may add a name and phone and get a report code at the end.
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
  const { submitReport, submitGuestReport, isSubmitting } = useReportStore();
  const [permission, requestPermission] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [step, setStep] = useState<Step>('camera');
  const [photo, setPhoto] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>('overflow_bin');
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState<string | undefined>();
  // Saved on the phone because there was no connection; it sends itself later
  const [queued, setQueued] = useState(false);
  const [sendState, setSendState] = useState<'idle' | 'loading' | 'done'>('idle');
  const { style: shakeStyle, shake } = useShake();
  // One key per report: every try, and the outbox after it, sends the same one
  const [clientKey, setClientKey] = useState(randomKey);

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

  function reset() {
    setClientKey(randomKey());
    setPhoto(null);
    setKind('overflow_bin');
    setNote('');
    setNoteOpen(false);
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
        setPhoto(shot.uri);
        haptic('medium');
        setStep('type');
      }
    } catch {
      setError(tr.common.error);
    } finally {
      setCapturing(false);
    }
  }

  async function send() {
    if (!photo) return setError(tr.report.photoNeeded);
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
      description: note.trim() || undefined,
      photo,
      guestName: name.trim() || undefined,
      guestPhone: phone.trim() || undefined,
      clientKey,
    };
    try {
      const id = guest ? await submitGuestReport(payload) : await submitReport(payload);
      setSentId(id);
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
    <View style={[styles.place, { backgroundColor: brand.white }]} accessibilityLiveRegion="polite">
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
        <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.lg }]}>
          <View style={styles.column}>
            <IconButton
              icon="chevronLeft"
              label={tr.common.back}
              variant="plain"
              onPress={onExit}
            />
            <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
              <View style={[styles.bigIcon, { backgroundColor: c.surface }]}>
                <Icon name="cameraLine" size={40} />
              </View>
              <T v="h1">{tr.report.cameraNeeded}</T>
              <T v="body" muted>
                {tr.report.cameraWhy}
              </T>
              <Button
                label={tr.report.allowCamera}
                icon="camera"
                onPress={requestPermission}
                full
              />
            </View>
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.fill, { backgroundColor: brand.black }]}>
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
              <ActivityIndicator color={brand.forest} />
            ) : (
              <View style={styles.shutterInner} />
            )}
          </Press>
        </View>
      </View>
    );
  }

  const photoTop = photo ? (
    <View>
      <Image source={{ uri: photo }} style={styles.photo} accessibilityLabel={tr.report.title} />
      {step !== 'done' ? (
        <View style={styles.retake}>
          <Button
            label={tr.report.retake}
            icon="refresh"
            variant="light"
            small
            onPress={() => setStep('camera')}
          />
        </View>
      ) : (
        <View style={styles.stamp} accessibilityElementsHidden>
          <T v="h2" color={brand.white} style={{ letterSpacing: 2 }}>
            {tr.report.stamp}
          </T>
        </View>
      )}
    </View>
  ) : null;

  const kinds: { key: Kind; label: string; hint: string; icon: IconName }[] = [
    { key: 'overflow_bin', label: tr.types.overflow, hint: tr.types.overflowHint, icon: 'bin' },
    { key: 'illegal_dumping', label: tr.types.dumping, hint: tr.types.dumpingHint, icon: 'dump' },
  ];

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={c.scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <View style={[styles.column, styles.bar]}>
        {step !== 'done' ? (
          <IconButton
            icon="chevronLeft"
            label={tr.common.back}
            variant="plain"
            onPress={() => setStep(step === 'send' ? 'type' : 'camera')}
          />
        ) : (
          <IconButton icon="close" label={tr.common.close} variant="plain" onPress={onExit} />
        )}
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.column, { gap: space.xl }]}>
          {photoTop}

          {/* ---------- 2. What did you see? ---------- */}
          {step === 'type' ? (
            <>
              <T v="h1" accessibilityRole="header">
                {tr.report.whatQ}
              </T>
              <View style={styles.kinds}>
                {kinds.map((k) => (
                  <Card
                    key={k.key}
                    onPress={() => {
                      setKind(k.key);
                      setStep('send');
                    }}
                    style={styles.kind}
                    accessibilityLabel={`${k.label}. ${k.hint}`}
                  >
                    <Icon name={k.icon} size={32} />
                    <T v="title" style={{ marginTop: 12 }}>
                      {k.label}
                    </T>
                    <T v="small" muted>
                      {k.hint}
                    </T>
                  </Card>
                ))}
              </View>
            </>
          ) : null}

          {/* ---------- 3. Ready to send? ---------- */}
          {step === 'send' ? (
            <View style={{ gap: space.lg }}>
              <T v="h1" accessibilityRole="header">
                {tr.report.readyQ}
              </T>
              <View style={styles.tags}>
                <View style={[styles.tag, { backgroundColor: c.surface }]}>
                  <Icon name={kind === 'overflow_bin' ? 'bin' : 'dump'} size={18} />
                  <T v="label">{kind === 'overflow_bin' ? tr.types.overflow : tr.types.dumping}</T>
                </View>
                <View style={[styles.tag, { backgroundColor: c.surface, maxWidth: '100%' }]}>
                  <Icon name="pin" size={18} />
                  <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {locating ? tr.report.locating : (place?.address ?? tr.report.noPlace)}
                  </T>
                </View>
              </View>
              {noteOpen ? (
                <Field
                  label={tr.report.note}
                  value={note}
                  onChangeText={setNote}
                  placeholder={tr.report.notePlaceholder}
                  multiline
                  maxLength={500}
                  autoFocus
                />
              ) : (
                <Press
                  onPress={() => setNoteOpen(true)}
                  accessibilityRole="button"
                  style={[styles.dashed, { borderColor: c.line }]}
                >
                  <Icon name="plus" size={22} color={c.muted} />
                  <T v="label" muted>
                    {tr.report.note}{' '}
                    <T v="small" muted>
                      ({tr.common.optional})
                    </T>
                  </T>
                </Press>
              )}
              {guest ? (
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
              ) : null}
              {error ? <Banner icon="danger" text={error} /> : null}
              <Animated.View style={shakeStyle}>
                <Button
                  label={tr.report.send}
                  icon="send"
                  onPress={send}
                  state={sendState}
                  disabled={isSubmitting && sendState === 'idle'}
                  full
                />
              </Animated.View>
            </View>
          ) : null}

          {/* ---------- 4. Sent ---------- */}
          {step === 'done' ? (
            <View style={{ gap: space.lg }}>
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
              {guest && sentId ? (
                <Card>
                  <T v="overline" muted>
                    {tr.report.code}
                  </T>
                  <T v="h1" selectable style={{ marginTop: 6 }}>
                    {sentId}
                  </T>
                  <T v="small" muted style={{ marginTop: 6 }}>
                    {tr.report.codeBody}
                  </T>
                </Card>
              ) : null}
              {queued ? null : guest ? (
                <Button
                  label={tr.report.checkStatus}
                  icon="search"
                  onPress={() => onStatus?.(sentId)}
                  full
                />
              ) : (
                <Button
                  label={tr.report.follow}
                  icon="arrowRight"
                  onPress={() => onFollow?.(sentId)}
                  full
                />
              )}
              <Button
                label={tr.report.another}
                icon="camera"
                variant="tonal"
                onPress={reset}
                full
              />
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: {
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    flex: 0,
  },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center' },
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
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.hero,
    backgroundColor: brand.forest,
  },
  retake: { position: 'absolute', right: 12, bottom: 12 },
  stamp: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: brand.white,
    backgroundColor: brand.forest,
    transform: [{ rotate: '-6deg' }],
  },
  kinds: { flexDirection: 'row', gap: space.md },
  kind: { flex: 1, minHeight: 170 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    height: 40,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dashed: {
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
});
