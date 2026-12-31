import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getCurrentLocation,
  getLocationIfAllowed,
  LocationResult,
  Place,
} from '@/services/location';
import { getApiErrorMessage, Report, reportsApi } from '@/services/api';
import { ReportPhoto, uploadReportPhoto, useReportStore } from '@/store/reportStore';
import { isRetryable, useOutboxStore } from '@/store/outboxStore';
import { useGuestReportStore } from '@/store/guestReportStore';
import { BackHeader, Screen } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { useGrid } from '@/ui/grid';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Card, Chip } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Icon, IconName, Press, T, haptic } from '@/ui/core';
import { HowCard, SayField } from './home';
import { PlacePicker } from './PlacePicker';
import { StepThread, Thumb } from './reports';
import { useTheme } from '@/theme/theme';
import { brand, radius, space } from '@/theme/tokens';
import { timeAgo, useT } from '@/i18n';
import { randomKey } from '@/utils/randomKey';
import { maxPerReport } from '@/config/photos.json';
import { gpsRetrySeconds } from '@/config/map.json';
import { ownReportOf, reportIdOf, statusSentence } from '@/utils/reports';

type Kind = 'overflow_bin' | 'illegal_dumping';
type Step = 'camera' | 'place' | 'compose' | 'done';
type PhotoState = 'sending' | 'sent' | 'waiting';
interface Shot {
  id: string;
  uri: string;
}

const NOTE_MAX = 500;
const SMALL_SCREEN = 740;

/**
 * Reporting in two taps: take a photo, say what it is, send. More photos can be added before
 * sending, up to the limit in config/photos.json. Once the type is chosen the
 * app asks whether the place is already reported. If it is, the person can say "me too"
 * and save their data; if not, the photos start uploading, so sending is quick by the time
 * a note is typed. When the phone cannot find the place, or finds it wrong, it is set by
 * hand (PlacePicker). Citizens and guests share it; guests may add a name and phone and get a
 * report code at the end.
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
  const { width, beside, wide } = useGrid();
  const { submitReport, submitGuestReport, isSubmitting, lastSent, myReports } = useReportStore();
  const [permission, requestPermission] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [step, setStep] = useState<Step>('camera');
  const [photos, setPhotos] = useState<Shot[]>([]);
  // The photo shown large, which "Retake" and "Remove" are about
  const [shown, setShown] = useState(0);
  // The photo the next shot replaces; null adds one
  const [retaking, setRetaking] = useState<number | null>(null);
  // Whether the camera was opened from the photos, so its back button returns to them
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [contact, setContact] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  // What the phone itself found; offered once when the place was set by hand without it
  const [gps, setGps] = useState<LocationResult | null>(null);
  const [offerClosed, setOfferClosed] = useState(false);
  const [placeFrom, setPlaceFrom] = useState<Step>('compose');
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState<string | undefined>();
  const [sentAt, setSentAt] = useState('');
  // Saved on the phone because there was no connection; it sends itself later
  const [queued, setQueued] = useState(false);
  const [sendState, setSendState] = useState<'idle' | 'loading' | 'done'>('idle');
  const { style: shakeStyle, shake } = useShake();
  // One key per report: every try, and the outbox after it, sends the same one
  const [clientKey, setClientKey] = useState(randomKey);
  // Uploads by photo, in the order they started
  const uploads = useRef(new Map<string, Promise<string | undefined>>());
  const [photoStates, setPhotoStates] = useState<Record<string, PhotoState>>({});
  // The open report this one would be grouped with, and whether the person joined it
  const [near, setNear] = useState<Report | null>(null);
  // The answer about the place is in, so a report that joins none may upload its photos
  const [asked, setAsked] = useState(false);
  const [joining, setJoining] = useState(false);

  /** A place set by hand stays; what the phone found is then only offered. */
  const foundPlace = useCallback((found: LocationResult | null) => {
    setGps(found);
    setPlace((now) =>
      now?.source === 'manual' ? now : found && { ...found, source: 'gps', precision: 'exact' },
    );
  }, []);

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      foundPlace(await getCurrentLocation());
    } catch {
      foundPlace(null);
    } finally {
      setLocating(false);
    }
  }, [foundPlace]);

  const byHand = place?.source === 'manual';
  const waitForGps = step === 'compose' && byHand && !gps && !offerClosed;
  useEffect(() => {
    if (!waitForGps) return;
    let current = true;
    const look = async () => {
      const found = await getLocationIfAllowed();
      if (current && found) foundPlace(found);
    };
    const timer = setInterval(look, gpsRetrySeconds * 1000);
    // Back from the phone's settings, where location may have been turned on
    const sub = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => {
      current = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [waitForGps, foundPlace]);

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

  // Their own reports, to recognise a place they already sent
  useEffect(() => {
    if (!guest && !useReportStore.getState().myLoaded) useReportStore.getState().fetchMyReports();
  }, [guest]);

  useEffect(() => {
    if (step !== 'compose' || !kind || (locating && !place)) return;
    let current = true;
    // The middle of an area says nothing about what is reported around it
    const known =
      place?.precision === 'exact'
        ? reportsApi.getNearby(kind, place.latitude, place.longitude).then(
            ({ data }) => data.report,
            // No signal, or an API without it: report as usual, and the server groups it
            () => null,
          )
        : Promise.resolve(null);
    known.then((report) => {
      if (!current) return;
      setNear(report);
      setAsked(true);
    });
    return () => {
      current = false;
    };
  }, [step, kind, place, locating]);

  useEffect(() => {
    if (step !== 'compose' || !asked || near) return;
    for (const shot of photos) if (!uploads.current.has(shot.id)) startUpload(shot);
    // startUpload only reads the photo it is given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, asked, near, photos]);

  useEffect(() => {
    if (sendState !== 'done') return;
    const timer = setTimeout(() => setStep('done'), 650);
    return () => clearTimeout(timer);
  }, [sendState]);

  function openPlace() {
    setPlaceFrom(step);
    setReady(false);
    setError('');
    setStep('place');
  }

  /** One step back, with the photos kept; false when that is out of the report. */
  function stepBack() {
    if (sendState !== 'idle') return step !== 'done';
    if (step === 'place') setStep(placeFrom);
    else if (step === 'compose') {
      openCamera(null);
      setAdding(false);
    } else if (step === 'camera' && adding) setStep('compose');
    else return false;
    return true;
  }
  const latestBack = useRef(stepBack);
  latestBack.current = stepBack;
  // The phone's own back button does what the arrow on the screen does
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => latestBack.current());
      return () => back.remove();
    }, []),
  );

  function openCamera(replace: number | null) {
    setRetaking(replace);
    setAdding(true);
    setReady(false);
    setStep('camera');
  }

  function removeShown() {
    uploads.current.delete(photos[shown].id);
    setPhotos(photos.filter((_, i) => i !== shown));
    setShown(Math.max(0, shown - 1));
    haptic();
  }

  function reset() {
    setClientKey(randomKey());
    uploads.current.clear();
    setPhotoStates({});
    setPhotos([]);
    setShown(0);
    setRetaking(null);
    setAdding(false);
    setAsked(false);
    setKind(null);
    setDetails([]);
    setNote('');
    setError('');
    setSentId(undefined);
    setNear(null);
    setJoining(false);
    setQueued(false);
    setSendState('idle');
    setReady(false);
    setPlace(null);
    setOfferClosed(false);
    setStep('camera');
    locate();
  }

  async function capture() {
    if (!cam.current || !ready || capturing || full) return;
    setCapturing(true);
    try {
      const shot = await cam.current.takePictureAsync({ quality: 0.7 });
      if (shot?.uri) {
        const at = retaking ?? photos.length;
        const next = [...photos];
        if (retaking !== null) uploads.current.delete(photos[retaking].id);
        next[at] = { id: randomKey(), uri: shot.uri };
        setPhotos(next);
        setShown(at);
        haptic('medium');
        setError('');
        // The first photo goes straight on; after it the camera stays for as many as they want
        if (!photos.length || retaking !== null || next.length >= maxPerReport) setStep('compose');
      }
    } catch {
      setError(tr.common.error);
    } finally {
      setCapturing(false);
    }
  }

  function startUpload({ id, uri }: Shot) {
    const mark = (state: PhotoState) => setPhotoStates((all) => ({ ...all, [id]: state }));
    mark('sending');
    // One at a time: on a weak connection the first photos arrive instead of none
    const before = [...uploads.current.values()].at(-1);
    const sending = Promise.resolve(before).then(async () => {
      if (!uploads.current.has(id)) return undefined;
      try {
        const key = await uploadReportPhoto(uri, guest);
        mark('sent');
        return key;
      } catch {
        // No signal: sending the report tries again, and the outbox after that
        mark('waiting');
        return undefined;
      }
    });
    uploads.current.set(id, sending);
  }

  function choose(k: Kind) {
    if (k !== kind) {
      setNear(null);
      setAsked(false);
    }
    setKind(k);
    setError('');
  }

  /** Sends the report, or joins the open one at the same place when `sameAs` names it. */
  async function send(sameAs?: string) {
    if (!photos.length) return setError(tr.report.photoNeeded);
    if (!kind) {
      shake();
      return setError(tr.report.kindNeeded);
    }
    if (!place) return openPlace();
    setError('');
    setJoining(!!sameAs);
    setSendState('loading');
    const payload = {
      type: kind,
      latitude: place.latitude,
      longitude: place.longitude,
      locationSource: place.source,
      locationPrecision: place.precision,
      address: place.address,
      description:
        [details.join(', '), note.trim()].filter(Boolean).join('. ').slice(0, NOTE_MAX) ||
        undefined,
      sameAs,
      guestName: name.trim() || undefined,
      guestPhone: phone.trim() || undefined,
      clientKey,
    };
    let toSend: ReportPhoto[] = [];
    try {
      if (!sameAs) {
        toSend = await Promise.all(
          photos.map(async ({ id, uri }) => ({ uri, key: await uploads.current.get(id) })),
        );
      }
      const data = { ...payload, photos: toSend };
      const id = guest ? await submitGuestReport(data) : await submitReport(data);
      if (guest && id)
        useGuestReportStore.getState().remember({ code: id, address: place.address, type: kind });
      setSentId(id);
      setSentAt(new Date().toISOString());
      setSendState('done');
    } catch (err) {
      if (isRetryable(err)) {
        try {
          await useOutboxStore.getState().add(guest ? 'guest' : 'citizen', payload, toSend);
          setQueued(true);
          setSendState('done');
          return;
        } catch {
          // Could not even save it on the phone: fall through and say it failed
        }
      }
      setSendState('idle');
      shake();
      if (sameAs && (err as { response?: { status?: number } }).response?.status === 409) {
        // Cleaned while they were looking: their own photos are what count now
        setNear(null);
        return setError(tr.report.sameClosed);
      }
      setError(`${tr.report.failed}. ${getApiErrorMessage(err)}`);
    }
  }

  const full = retaking === null && photos.length >= maxPerReport;

  const placeChip = (
    <View style={styles.place} accessibilityLiveRegion="polite">
      <Press
        onPress={openPlace}
        disabled={sendState !== 'idle'}
        accessibilityRole="button"
        accessibilityLabel={
          place ? `${place.address}. ${tr.report.changePlace}` : tr.report.setPlace
        }
        style={styles.placeName}
      >
        {locating && !place ? (
          <ActivityIndicator size="small" color={brand.forest} />
        ) : (
          <Icon name={place ? 'pinOn' : 'pin'} size={18} color={brand.black} />
        )}
        <T v="label" color={brand.black} numberOfLines={1} style={{ flexShrink: 1 }}>
          {place ? place.address : locating ? tr.report.locating : tr.report.setPlace}
        </T>
        {place ? <Icon name="edit" size={16} color={brand.black} /> : null}
      </Press>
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

  if (step === 'place') {
    return (
      <PlacePicker
        start={place}
        onBack={stepBack}
        onDone={(next) => {
          setPlace(next);
          // They saw where the phone put them and chose another spot
          setOfferClosed(!!gps);
          setStep(placeFrom);
        }}
      />
    );
  }

  // ---------- 1. Full-screen live camera ----------
  if (step === 'camera') {
    if (!permission) return <View style={{ flex: 1, backgroundColor: brand.black }} />;
    if (!permission.granted) {
      return (
        <FieldPage
          header={<BackHeader onBack={onExit} />}
          field={
            <SayField
              title={tr.report.cameraNeeded}
              body={tr.report.cameraWhy}
              action={tr.report.allowCamera}
              onAction={requestPermission}
            />
          }
        >
          <HowCard page />
        </FieldPage>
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
          <IconButton
            icon="chevronLeft"
            label={tr.common.back}
            variant="glass"
            onPress={() => stepBack() || onExit()}
          />
          {placeChip}
        </View>
        <View style={[styles.camBottom, { paddingBottom: insets.bottom + 28 }]}>
          {error ? <Banner text={error} /> : null}
          <View style={styles.aim}>
            <T v="label" color={brand.white} center>
              {full
                ? tr.report.aimFull(maxPerReport)
                : photos.length && retaking === null
                  ? tr.report.aimMore
                  : tr.report.aim}
            </T>
          </View>
          <View style={styles.shutterRow}>
            <View style={styles.side}>
              {photos.length && retaking === null ? (
                <View
                  accessible
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={tr.report.photoN(photos.length, maxPerReport)}
                >
                  <Image source={{ uri: photos[photos.length - 1].uri }} style={styles.lastShot} />
                  <View style={styles.shotCount}>
                    <T v="caption" color={brand.black}>
                      {photos.length}/{maxPerReport}
                    </T>
                  </View>
                </View>
              ) : null}
            </View>
            <Press
              onPress={capture}
              disabled={!ready || capturing || full}
              strength="medium"
              scaleTo={0.9}
              accessibilityRole="button"
              accessibilityLabel={tr.report.shutter}
              style={[styles.shutter, full && { opacity: 0.4 }]}
            >
              {capturing ? (
                <ActivityIndicator color={brand.white} />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </Press>
            <View style={styles.side}>
              {photos.length ? (
                <Button
                  label={tr.report.donePhotos}
                  variant="light"
                  small
                  onPress={() => setStep('compose')}
                />
              ) : null}
            </View>
          </View>
        </View>
      </View>
    );
  }

  // On a small phone the photo makes room, so "me too" is seen without scrolling
  const photoHeight = wide
    ? Math.max(240, Math.min(440, Math.round(height * 0.5)))
    : near && height < SMALL_SCREEN
      ? 120
      : Math.max(130, Math.min(300, Math.round(height * 0.24)));

  // ---------- 3. Sent ----------
  if (step === 'done') {
    const joined = !queued && !!lastSent?.siteId;
    const next = (
      <View style={beside ? styles.sentActions : { gap: space.sm }}>
        {queued ? null : (
          <Button
            label={guest ? tr.report.checkStatus : tr.report.follow}
            icon="arrowRight"
            variant={beside ? 'light' : 'primary'}
            onPress={() => (guest ? onStatus?.(sentId) : onFollow?.(sentId))}
            full={!beside}
          />
        )}
        <Button
          label={tr.report.another}
          icon="camera"
          variant="tonal"
          onPress={reset}
          full={!beside}
        />
      </View>
    );
    return (
      <FieldPage
        header={
          <View style={styles.bar}>
            <IconButton icon="close" label={tr.common.close} variant="plain" onPress={onExit} />
          </View>
        }
        footer={beside ? undefined : next}
        field={
          <View style={{ gap: space.xl }}>
            <View style={styles.sentRow}>
              <View style={{ flex: 1, gap: 6 }}>
                <T v="display" accessibilityRole="header" accessibilityLiveRegion="polite">
                  {queued
                    ? tr.outbox.savedTitle
                    : joined
                      ? tr.report.joinedTitle
                      : tr.report.sentTitle}
                </T>
                <T v="body" muted>
                  {queued
                    ? guest
                      ? tr.outbox.savedBodyGuest
                      : tr.outbox.savedBody
                    : joined
                      ? guest
                        ? tr.report.joinedBodyGuest
                        : tr.report.joinedBody
                      : guest
                        ? tr.report.sentBodyGuest
                        : tr.report.sentBody}
                </T>
              </View>
              {photos.length && !joining ? (
                <View>
                  <Image source={{ uri: photos[0].uri }} style={styles.sentPhoto} />
                  {photos.length > 1 ? (
                    <View style={[styles.shotCount, styles.sentCount]}>
                      <T v="caption" color={brand.black}>
                        +{photos.length - 1}
                      </T>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
            {guest && sentId ? (
              <View style={{ gap: 4 }}>
                <T v="small" muted>
                  {tr.report.code}
                </T>
                <T v="display" color={brand.sage} selectable style={{ letterSpacing: 2 }}>
                  {sentId}
                </T>
                <T v="small" muted>
                  {tr.report.codeBody} {tr.report.keptHere}
                </T>
              </View>
            ) : null}
            {beside ? next : null}
          </View>
        }
      >
        {queued ? (
          <HowCard page />
        ) : (
          <View style={{ gap: space.lg }}>
            <T v="h2" accessibilityRole="header">
              {tr.report.next}
            </T>
            <StepThread
              guest={guest}
              status={(joined && near?.steps && near.status) || 'pending'}
              steps={{
                assigned: null,
                onSite: null,
                cleaned: null,
                ...(joined ? near?.steps : {}),
                reported: sentAt,
              }}
            />
          </View>
        )}
      </FieldPage>
    );
  }

  // ---------- 2. What it is, and an optional note ----------
  const kinds: { key: Kind; label: string; hint: string; icon: IconName }[] = [
    { key: 'overflow_bin', label: tr.types.overflow, hint: tr.types.overflowHint, icon: 'bin' },
    { key: 'illegal_dumping', label: tr.types.dumping, hint: tr.types.dumpingHint, icon: 'dump' },
  ];
  // All the photos in one line: still sending, or kept for later, before all sent
  const states = photos.map(({ id }) => photoStates[id]);
  const n = photos.length;
  const photoSays: { icon: IconName; text: string } | null = states.includes('sending')
    ? { icon: 'upload', text: tr.report.photoSending(n) }
    : states.includes('waiting')
      ? { icon: 'offline', text: tr.report.photoWaiting(n) }
      : n > 0 && states.every((s) => s === 'sent')
        ? { icon: 'check', text: tr.report.photoSent(n) }
        : null;
  const side = Math.min(560, Math.round(width * 0.44));
  const own = near && !guest ? ownReportOf(myReports, near) : undefined;
  const busy = sendState !== 'idle';

  const sending = (
    <Animated.View style={[{ gap: space.sm, paddingTop: wide ? space.sm : space.md }, shakeStyle]}>
      {error ? <Banner icon="danger" text={error} /> : null}
      <Button
        label={tr.report.send}
        icon="send"
        onPress={() => send()}
        state={joining ? 'idle' : sendState}
        disabled={joining ? busy : isSubmitting && !busy}
        full
      />
    </Animated.View>
  );
  return (
    <Screen
      header={<BackHeader title={tr.report.title} onBack={stepBack} />}
      footer={wide ? undefined : sending}
    >
      <View style={wide ? styles.columns : { gap: space.lg }}>
        {n ? (
          <View style={[{ gap: space.sm }, wide && { width: side }]}>
            <View>
              <Image
                source={{ uri: photos[shown].uri }}
                style={[styles.photo, { height: photoHeight }]}
                accessibilityLabel={tr.report.photoN(shown + 1, n)}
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
                  disabled={busy}
                  onPress={() => openCamera(shown)}
                />
              </View>
              <View style={styles.photoPlace}>{placeChip}</View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.strip}
            >
              {photos.map(({ id, uri }, i) => (
                <Press
                  key={id}
                  onPress={() => setShown(i)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: i === shown }}
                  accessibilityLabel={tr.report.photoN(i + 1, n)}
                  style={[styles.pick, { borderColor: i === shown ? c.primary : c.bg }]}
                >
                  <Image source={{ uri }} style={styles.pickPhoto} />
                </Press>
              ))}
              {n < maxPerReport ? (
                <Press
                  onPress={() => openCamera(null)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={tr.report.addPhoto}
                  style={[styles.add, { backgroundColor: c.surface }]}
                >
                  <Icon name="plus" size={20} />
                  {n === 1 ? <T v="label">{tr.report.addPhoto}</T> : null}
                </Press>
              ) : null}
              {n > 1 ? (
                <Press
                  onPress={removeShown}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={tr.report.removePhoto}
                  style={[styles.add, { backgroundColor: c.surface }]}
                >
                  <Icon name="trash" size={20} />
                </Press>
              ) : null}
            </ScrollView>
          </View>
        ) : null}

        <View style={[{ gap: space.lg }, wide && { flex: 1 }]}>
          {byHand && gps && !offerClosed ? (
            <Card style={{ gap: space.md }}>
              <View style={styles.near} accessibilityLiveRegion="polite">
                <Icon name="pinOn" size={24} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="title">{tr.report.gpsFound}</T>
                  <T v="small" muted>
                    {gps.address}
                  </T>
                </View>
              </View>
              <View style={styles.offer}>
                <Button
                  label={tr.report.gpsUse}
                  small
                  onPress={() => setPlace({ ...gps, source: 'gps', precision: 'exact' })}
                />
                <Button
                  label={tr.report.gpsKeep}
                  variant="tonal"
                  small
                  onPress={() => setOfferClosed(true)}
                />
              </View>
            </Card>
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

          {near ? (
            <Card style={{ gap: space.md }}>
              <View style={styles.near} accessibilityLiveRegion="polite">
                <Thumb
                  uri={near.photoUrl}
                  size={64}
                  icon={kind === 'overflow_bin' ? 'bin' : 'dump'}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="title">{own ? tr.report.nearMine : tr.report.nearTitle}</T>
                  <T v="small">{statusSentence(tr, near.status, near.crewName)}</T>
                  <T v="caption" muted>
                    {[
                      timeAgo(tr, near.createdAt),
                      (near.siteReports ?? 1) > 1 && tr.detail.siteReports(near.siteReports ?? 1),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </T>
                </View>
              </View>
              <Button
                label={own ? tr.report.openMine : tr.report.meToo}
                icon={own ? 'arrowRight' : 'userPlus'}
                variant="tonal"
                onPress={() => (own ? onFollow?.(reportIdOf(own)) : send(near.reportId))}
                state={joining ? sendState : 'idle'}
                disabled={busy && !joining}
                full
              />
              <T v="caption" muted>
                {tr.report.nearBody}
              </T>
            </Card>
          ) : null}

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
          {wide ? sending : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { height: 64, flexDirection: 'row', alignItems: 'center', marginLeft: -10 },
  sentActions: { flexDirection: 'row', gap: space.md },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 40 },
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
  placeName: { flexShrink: 1, height: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  offer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  shutterRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  side: { flex: 1, alignItems: 'center' },
  lastShot: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: brand.white,
  },
  shotCount: {
    position: 'absolute',
    right: -8,
    top: -8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: brand.sage,
  },
  sentCount: { top: 6, right: 6 },
  strip: { gap: 8, alignItems: 'center' },
  pick: { borderWidth: 2, borderRadius: 16, padding: 2 },
  pickPhoto: { width: 48, height: 48, borderRadius: 12, backgroundColor: brand.forest },
  add: {
    height: 52,
    minWidth: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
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
  kind: { flex: 1, minHeight: 112, padding: 14, gap: 2, borderRadius: radius.card, borderWidth: 2 },
  kindTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  near: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sentRow: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  sentPhoto: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: brand.black },
});
