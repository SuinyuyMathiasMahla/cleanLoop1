import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useCrewStore, CreateCrewInput, CrewMember } from '../store/crewStore';
import { StatusBadge } from '../components/common/StatusBadge';
import { Button, ButtonState, IconButton } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Confirm, Modal } from '../components/common/Modal';
import { EmptyState, LoadError } from '../components/common/EmptyState';
import { Avatar, Banner, NumberTile, Page, PageHead } from '../ui/blocks';
import { Icon, useShake } from '../ui/core';
import { ago, Dict, useT } from '../i18n';

interface CrewForm {
  name: string;
  email: string;
  phone: string;
  location: string;
  locationLat: string;
  locationLng: string;
  temporaryPassword: string;
  confirm: string;
}

const EMPTY: CrewForm = {
  name: '',
  email: '',
  phone: '',
  location: '',
  locationLat: '',
  locationLng: '',
  temporaryPassword: '',
  confirm: '',
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Turn API and network failures into a sentence a council officer can act on. */
function friendlyError(tr: Dict, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const low = msg.toLowerCase();
  if (msg.includes('409') || low.includes('already exists') || low.includes('usernameexists'))
    return tr.crew.errExists;
  if (
    msg.includes('401') ||
    msg.includes('403') ||
    low.includes('unauthorized') ||
    low.includes('forbidden')
  )
    return tr.crew.errPermission;
  if (msg.includes('500') || msg.includes('502') || msg.includes('503')) return tr.crew.errServer;
  if (low.includes('network') || low.includes('fetch')) return tr.crew.errNetwork;
  if (
    msg.length < 120 &&
    !msg.includes('at ') &&
    !msg.includes('Exception') &&
    !msg.includes('arn:aws')
  )
    return msg;
  return tr.crew.errGeneric;
}

export function CrewPage() {
  const tr = useT();
  const {
    crew,
    total,
    isLoading,
    error,
    fetchCrew,
    createCrew,
    updateLocation,
    deactivateCrew,
    clearError,
  } = useCrewStore();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<CrewForm>(EMPTY);
  const [tried, setTried] = useState(false);
  const [createState, setCreateState] = useState<ButtonState>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [toDeactivate, setToDeactivate] = useState<CrewMember | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [editing, setEditing] = useState<CrewMember | null>(null);
  const [base, setBase] = useState('');
  const [baseTried, setBaseTried] = useState(false);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [baseState, setBaseState] = useState<ButtonState>('idle');
  const { shakeClass, onAnimationEnd, shake } = useShake();

  useEffect(() => {
    void fetchCrew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phone = form.phone.replace(/[\s\-().]/g, '');
  const pw = form.temporaryPassword;
  const oneCoord = !!form.locationLat.trim() !== !!form.locationLng.trim();
  const errs = {
    name: !form.name.trim()
      ? tr.crew.errName
      : form.name.trim().length < 2
        ? tr.crew.errNameShort
        : undefined,
    email: !form.email.trim()
      ? tr.crew.errEmail
      : !EMAIL.test(form.email.trim())
        ? tr.crew.errEmailBad
        : undefined,
    phone: !phone
      ? undefined
      : !phone.startsWith('+')
        ? tr.crew.errPhoneCode
        : !/^\+\d{7,15}$/.test(phone)
          ? tr.crew.errPhoneBad
          : undefined,
    location: form.location.trim() ? undefined : tr.crew.errLocation,
    locationLat: oneCoord ? tr.crew.errCoords : undefined,
    temporaryPassword: !pw
      ? tr.crew.errPw
      : pw.length < 8
        ? tr.crew.errPwShort
        : !/[A-Z]/.test(pw)
          ? tr.crew.errPwUpper
          : !/[0-9]/.test(pw)
            ? tr.crew.errPwNumber
            : undefined,
    confirm: form.confirm && form.confirm === pw ? undefined : tr.crew.errConfirm,
  };

  const set = (key: keyof CrewForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [key]: e.target.value }));

  const closeAdd = () => {
    setAdding(false);
    setForm(EMPTY);
    setTried(false);
    setSubmitError(null);
    setCreateState('idle');
  };

  const submit = async () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return shake();
    setCreateState('loading');
    setSubmitError(null);
    try {
      const input: CreateCrewInput = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: phone || undefined,
        location: form.location.trim() || undefined,
        locationLat: form.locationLat.trim() ? Number(form.locationLat) : undefined,
        locationLng: form.locationLng.trim() ? Number(form.locationLng) : undefined,
        temporaryPassword: pw,
      };
      await createCrew(input);
      setCreateState('done');
      setTimeout(closeAdd, 700);
    } catch (err) {
      setCreateState('idle');
      setSubmitError(friendlyError(tr, err));
      shake();
    }
  };

  const openBase = (m: CrewMember) => {
    setEditing(m);
    setBase(m.location ?? '');
    setForm((f) => ({
      ...f,
      locationLat: m.locationLat?.toString() ?? '',
      locationLng: m.locationLng?.toString() ?? '',
    }));
    setBaseError(null);
    setBaseTried(false);
    setBaseState('idle');
  };

  const saveBase = async () => {
    setBaseTried(true);
    if (!editing || !base.trim()) return shake();
    setBaseState('loading');
    setBaseError(null);
    try {
      const lat = form.locationLat.trim()
        ? Number(form.locationLat)
        : (editing.locationLat ?? undefined);
      const lng = form.locationLng.trim()
        ? Number(form.locationLng)
        : (editing.locationLng ?? undefined);
      await updateLocation(editing.crewId, base.trim(), lat, lng);
      setBaseState('done');
      setTimeout(() => setEditing(null), 700);
    } catch (err) {
      setBaseState('idle');
      setBaseError(friendlyError(tr, err));
    }
  };

  const confirmDeactivate = async () => {
    if (!toDeactivate) return;
    setDeactivating(true);
    try {
      await deactivateCrew(toDeactivate.crewId);
      setToDeactivate(null);
    } catch {
      // The store keeps the error and the page shows it.
    } finally {
      setDeactivating(false);
    }
  };

  const activeCount = crew.filter((c) => c.status === 'active').length;
  const openTasks = crew.reduce((n, c) => n + (c.activeTasks ?? 0), 0);

  return (
    <Page>
      <PageHead
        title={tr.crew.title}
        sub={tr.crew.sub(total || crew.length)}
        actions={
          <Button
            size="sm"
            icon="userPlus"
            onClick={() => {
              clearError();
              setAdding(true);
            }}
          >
            {tr.crew.add}
          </Button>
        }
      />

      {error && crew.length > 0 && <Banner tone="error">{tr.common.error}</Banner>}

      {(isLoading || crew.length > 0) && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <NumberTile label={tr.crew.members} value={total || crew.length} loading={isLoading} />
          <NumberTile label={tr.status.active} value={activeCount} loading={isLoading} />
          <NumberTile
            label={tr.status.inactive}
            value={Math.max(0, crew.length - activeCount)}
            loading={isLoading}
          />
          <NumberTile
            label={tr.crew.openTasks}
            value={openTasks}
            loading={isLoading}
            strong={openTasks > 0}
          />
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-56 rounded-card" />
          ))}
        </div>
      ) : error && crew.length === 0 ? (
        <div className="rounded-card bg-surface">
          <LoadError onRetry={() => void fetchCrew()} />
        </div>
      ) : crew.length === 0 ? (
        <div className="rounded-card bg-surface">
          <EmptyState
            icon="group"
            title={tr.crew.emptyTitle}
            description={tr.crew.emptyBody}
            action={
              <Button icon="userPlus" onClick={() => setAdding(true)}>
                {tr.crew.add}
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {crew.map((m) => (
            <li key={m.crewId} className="flex flex-col rounded-card bg-surface p-5">
              <div className="flex items-start gap-3">
                <Avatar name={m.name} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-bold leading-tight">{m.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {m.lastLogin ? tr.crew.lastSeen(ago(tr, m.lastLogin)) : tr.crew.never}
                  </p>
                </div>
                <StatusBadge status={m.status} />
              </div>

              <dl className="mt-4 space-y-2 text-sm">
                <Line icon="mail" value={m.email} />
                {m.phone && <Line icon="phone" value={m.phone} />}
                <Line icon="pin" value={m.location || tr.crew.noBase} muted={!m.location} />
              </dl>

              <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                <div>
                  <p
                    className={clsx(
                      'text-[32px] font-extrabold leading-none tabular-nums',
                      !m.activeTasks && 'text-muted',
                    )}
                  >
                    {m.activeTasks ?? 0}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-muted">{tr.crew.tasksOpen}</p>
                </div>
                <div className="flex gap-1">
                  <IconButton
                    icon="map"
                    label={tr.crew.editBase}
                    variant="tonal"
                    size="sm"
                    tipSide="top"
                    onClick={() => openBase(m)}
                  />
                  {m.status === 'active' && (
                    <IconButton
                      icon="close"
                      label={tr.crew.deactivate}
                      variant="tonal"
                      size="sm"
                      tipSide="top"
                      onClick={() => setToDeactivate(m)}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={adding}
        onClose={closeAdd}
        title={tr.crew.addTitle}
        size="md"
        footer={
          <>
            <Button variant="tonal" onClick={closeAdd}>
              {tr.common.cancel}
            </Button>
            <Button state={createState} onClick={() => void submit()}>
              {tr.crew.createBtn}
            </Button>
          </>
        }
      >
        <div className={clsx('space-y-5', shakeClass)} onAnimationEnd={onAnimationEnd}>
          {submitError && <Banner tone="error">{submitError}</Banner>}
          <p className="overline">{tr.crew.secWho}</p>
          <Input
            label={tr.crew.fName}
            icon="user"
            value={form.name}
            onChange={set('name')}
            error={errs.name}
            showError={tried}
            autoComplete="off"
            required
          />
          <Input
            label={tr.crew.fEmail}
            icon="mail"
            type="email"
            value={form.email}
            onChange={set('email')}
            error={errs.email}
            showError={tried}
            autoComplete="off"
            required
          />
          <Input
            label={tr.crew.fPhone}
            icon="phone"
            type="tel"
            value={form.phone}
            onChange={set('phone')}
            error={errs.phone}
            showError={tried}
            hint={tr.crew.fPhoneHint}
          />

          <p className="overline pt-2">{tr.crew.secBase}</p>
          <Input
            label={tr.crew.fBase}
            icon="pin"
            value={form.location}
            onChange={set('location')}
            error={errs.location}
            showError={tried}
            hint={tr.crew.fBaseHint}
            required
          />
          <Coords
            tr={tr}
            lat={form.locationLat}
            lng={form.locationLng}
            onLat={set('locationLat')}
            onLng={set('locationLng')}
            error={errs.locationLat}
            showError={tried}
          />

          <p className="overline pt-2">{tr.crew.secSignIn}</p>
          <Input
            label={tr.crew.fPw}
            icon="lock"
            type={show ? 'text' : 'password'}
            value={pw}
            onChange={set('temporaryPassword')}
            error={errs.temporaryPassword}
            showError={tried}
            hint={tr.crew.fPwHint}
            autoComplete="new-password"
            required
            right={
              <IconButton
                icon={show ? 'eyeOff' : 'eye'}
                label={show ? tr.common.hide : tr.common.show}
                size="sm"
                onClick={() => setShow(!show)}
              />
            }
          />
          <Input
            label={tr.crew.fConfirm}
            icon="lock"
            type={show ? 'text' : 'password'}
            value={form.confirm}
            onChange={set('confirm')}
            error={errs.confirm}
            showError={tried}
            autoComplete="new-password"
            required
          />
        </div>
      </Modal>

      {editing && (
        <Modal
          isOpen
          onClose={() => setEditing(null)}
          title={tr.crew.baseTitle(editing.name)}
          size="sm"
          footer={
            <>
              <Button variant="tonal" onClick={() => setEditing(null)}>
                {tr.common.cancel}
              </Button>
              <Button state={baseState} onClick={() => void saveBase()}>
                {tr.crew.saveBase}
              </Button>
            </>
          }
        >
          <div className={clsx('space-y-5', shakeClass)} onAnimationEnd={onAnimationEnd}>
            {baseError && <Banner tone="error">{baseError}</Banner>}
            <Input
              label={tr.crew.fBase}
              icon="pin"
              value={base}
              onChange={(e) => setBase(e.target.value)}
              error={base.trim() ? undefined : tr.crew.errBase}
              showError={baseTried}
              hint={tr.crew.baseHint}
              required
            />
            <Coords
              tr={tr}
              lat={form.locationLat}
              lng={form.locationLng}
              onLat={set('locationLat')}
              onLng={set('locationLng')}
            />
          </div>
        </Modal>
      )}

      <Confirm
        isOpen={!!toDeactivate}
        title={tr.crew.deTitle}
        body={tr.crew.deBody(toDeactivate?.name ?? '')}
        action={tr.crew.deactivate}
        busy={deactivating}
        onConfirm={() => void confirmDeactivate()}
        onClose={() => setToDeactivate(null)}
      />
    </Page>
  );
}

function Line({
  icon,
  value,
  muted,
}: {
  icon: 'mail' | 'phone' | 'pin';
  value: string;
  muted?: boolean;
}) {
  return (
    <div className={clsx('flex items-center gap-2', muted && 'text-muted')}>
      <Icon name={icon} size={16} className="text-muted" />
      <span className="min-w-0 truncate">{value}</span>
    </div>
  );
}

function Coords({
  tr,
  lat,
  lng,
  onLat,
  onLng,
  error,
  showError,
}: {
  tr: Dict;
  lat: string;
  lng: string;
  onLat: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onLng: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  showError?: boolean;
}) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <Input
          label={tr.crew.fLat}
          type="number"
          inputMode="decimal"
          step="any"
          value={lat}
          onChange={onLat}
          error={error}
          showError={showError}
        />
        <Input
          label={tr.crew.fLng}
          type="number"
          inputMode="decimal"
          step="any"
          value={lng}
          onChange={onLng}
        />
      </div>
      <p className="mt-2 px-4 text-xs text-muted">{tr.crew.coordsHelp}</p>
    </div>
  );
}
