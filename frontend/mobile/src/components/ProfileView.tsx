import React, { useCallback, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { profileApi, getApiErrorMessage, AlertPrefs } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { BackHeader } from '@/ui/Screen';
import { FieldPage } from '@/ui/FieldPage';
import { useGrid } from '@/ui/grid';
import { Button, IconButton } from '@/ui/Button';
import { Banner, Group, Row, Sheet, ToggleRow } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Icon, IconName, T } from '@/ui/core';
import { LangRow, ThemeRow } from '@/ui/Switchers';
import { HowCard } from './home';
import { useTheme } from '@/theme/theme';
import { brand, font, space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { useLangStore, useT } from '@/i18n';
import { initialsOf } from '@/utils/format';
import { shareText } from '@/utils/links';

export interface Impact {
  headline: [string, string];
  sub: string;
  /** Only what the numbers support; see utils/impact.ts. */
  facts?: { icon: IconName; label: string; value: string }[];
  /** What to share, once there is something to be proud of. */
  share?: string;
}

/** Profile: who you are, what your reports or tasks have done so far, then the settings. */
export function ProfileView({
  role,
  since,
  impact,
}: {
  role: 'citizen' | 'crew';
  since: string;
  impact: Impact;
}) {
  const tr = useT();
  const city = useCity();
  const router = useRouter();
  const { beside } = useGrid();
  const { user, logout, isLoading, updateUser } = useAuthStore();
  const [phone, setPhone] = useState('');
  const [sheet, setSheet] = useState<
    'edit' | 'how' | 'privacy' | 'contact' | 'out' | 'delete' | null
  >(null);
  const [alerts, setAlerts] = useState<AlertPrefs>({ community: true, tasks: true });
  const [copied, setCopied] = useState(false);
  const [alertError, setAlertError] = useState('');
  const [deleteState, setDeleteState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [deleteError, setDeleteError] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [tried, setTried] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [formError, setFormError] = useState('');
  const { style: shakeStyle, shake } = useShake();
  const citizen = role === 'citizen';

  useFocusEffect(
    useCallback(() => {
      let live = true;
      profileApi
        .get()
        .then(({ data }) => {
          if (!live) return;
          setPhone(data.phone ?? '');
          if (data.alerts) setAlerts(data.alerts);
          if (data.name && data.name !== useAuthStore.getState().user?.name)
            updateUser({ name: data.name });
          // The phone's choice wins, so push messages follow the language on screen
          const onScreen = useLangStore.getState().lang;
          if (data.language && data.language !== onScreen)
            profileApi.update({ language: onScreen }).catch(() => {});
        })
        .catch(() => {
          // The token already carries the name and email; the phone is optional.
        });
      return () => {
        live = false;
      };
    }, [updateUser]),
  );

  if (!user) return null;

  async function shareImpact() {
    if ((await shareText(impact.share!)) !== 'copied') return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function setAlert(kind: keyof AlertPrefs, on: boolean) {
    const before = alerts;
    setAlerts({ ...alerts, [kind]: on });
    setAlertError('');
    try {
      await profileApi.update({ alerts: { [kind]: on } });
    } catch {
      setAlerts(before);
      setAlertError(tr.profile.alertFailed);
    }
  }

  async function deleteAccount() {
    setDeleteState('loading');
    setDeleteError('');
    try {
      await profileApi.remove();
      setDeleteState('done');
      setTimeout(() => {
        setSheet(null);
        logout();
      }, 700);
    } catch (err) {
      setDeleteState('idle');
      setDeleteError(getApiErrorMessage(err));
    }
  }

  const nameErr = nameDraft.trim() ? undefined : tr.profile.nameNeeded;
  const phoneErr =
    phoneDraft.trim() && !/^\+?[\d\s\-()]{8,20}$/.test(phoneDraft.trim())
      ? tr.profile.phoneBad(city.phoneExample)
      : undefined;

  function openEdit() {
    setNameDraft(user!.name);
    setPhoneDraft(phone);
    setTried(false);
    setFormError('');
    setSaveState('idle');
    setSheet('edit');
  }

  async function save() {
    setTried(true);
    if (nameErr || phoneErr) return shake();
    setSaveState('loading');
    setFormError('');
    try {
      await profileApi.update({
        name: nameDraft.trim(),
        ...(phoneDraft.trim() ? { phone: phoneDraft.trim() } : {}),
      });
      await updateUser({ name: nameDraft.trim() });
      setPhone(phoneDraft.trim());
      setSaveState('done');
      setTimeout(() => setSheet(null), 700);
    } catch (err) {
      setSaveState('idle');
      setFormError(getApiErrorMessage(err));
      shake();
    }
  }

  return (
    <FieldPage
      header={<BackHeader title={tr.profile.title} />}
      field={
        <ProfileField
          name={user.name}
          email={user.email}
          about={citizen ? phone || since : since}
          impact={impact}
          copied={copied}
          onEdit={citizen ? openEdit : undefined}
          onShare={shareImpact}
        />
      }
    >
      <View style={{ gap: space.xl }}>
        {!citizen ? <Banner text={tr.profile.adminMade} /> : null}
        <View style={beside ? styles.columns : { gap: space.xl }}>
          <View style={[styles.settings, beside && { flex: 1 }]}>
            <Group title={tr.profile.app}>
              <LangRow />
              <ThemeRow />
              <Row
                icon="pin"
                label={tr.city.label}
                value={city.name}
                onPress={() => router.navigate('/city')}
              />
            </Group>
            <Group title={tr.profile.alerts}>
              {citizen ? (
                <ToggleRow
                  icon="bell"
                  label={tr.profile.alertCommunity}
                  hint={tr.profile.alertCommunityHint}
                  value={alerts.community}
                  onChange={(on) => setAlert('community', on)}
                />
              ) : (
                <ToggleRow
                  icon="tasks"
                  label={tr.profile.alertTasks}
                  hint={tr.profile.alertTasksHint}
                  value={alerts.tasks}
                  onChange={(on) => setAlert('tasks', on)}
                />
              )}
            </Group>
            {alertError ? <Banner icon="danger" text={alertError} /> : null}
          </View>
          <View style={[styles.settings, beside && { flex: 1 }]}>
            <Group title={tr.profile.help}>
              {citizen ? (
                <Row icon="info" label={tr.profile.how} onPress={() => setSheet('how')} />
              ) : null}
              <Row icon="shield" label={tr.profile.privacy} onPress={() => setSheet('privacy')} />
              <Row
                icon="city"
                label={tr.profile.contact(city.organisation)}
                onPress={() => setSheet('contact')}
              />
            </Group>
            <Group title={tr.profile.account}>
              <Row
                icon="logout"
                label={tr.common.signOut}
                chevron={false}
                onPress={() => setSheet('out')}
              />
              {citizen ? (
                <Row
                  icon="trash"
                  label={tr.profile.deleteAccount}
                  chevron={false}
                  onPress={() => {
                    setDeleteError('');
                    setDeleteState('idle');
                    setSheet('delete');
                  }}
                />
              ) : null}
            </Group>
          </View>
        </View>
        <T v="caption" muted center>
          {tr.profile.version(city.name)}
        </T>
      </View>

      <Sheet open={sheet === 'edit'} onClose={() => setSheet(null)} title={tr.profile.edit}>
        <Animated.View style={[{ gap: space.md }, shakeStyle]}>
          <Field
            label={tr.profile.name}
            value={nameDraft}
            onChangeText={setNameDraft}
            error={nameErr}
            showError={tried}
            autoCapitalize="words"
            autoComplete="name"
          />
          <Field
            label={tr.profile.phone}
            value={phoneDraft}
            onChangeText={setPhoneDraft}
            error={phoneErr}
            showError={tried}
            keyboardType="phone-pad"
            autoComplete="tel"
            help={tr.profile.phoneHint}
          />
          {formError ? <Banner icon="danger" text={formError} /> : null}
          <Button label={tr.common.save} onPress={save} state={saveState} full />
        </Animated.View>
      </Sheet>
      <Sheet open={sheet === 'how'} onClose={() => setSheet(null)}>
        <HowCard />
      </Sheet>
      <Sheet open={sheet === 'privacy'} onClose={() => setSheet(null)} title={tr.profile.privacy}>
        <T v="body">{tr.profile.privacyBody(city.name, city.organisation)}</T>
      </Sheet>
      <Sheet
        open={sheet === 'contact'}
        onClose={() => setSheet(null)}
        title={tr.profile.contact(city.organisation)}
      >
        <T v="body">{city.contact}</T>
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title={tr.profile.deleteQ}>
        <View style={{ gap: space.md }}>
          <T v="body">{tr.profile.deleteBody}</T>
          {deleteError ? <Banner icon="danger" text={deleteError} /> : null}
          <Button
            label={tr.profile.deleteConfirm}
            icon="trash"
            onPress={deleteAccount}
            state={deleteState}
            full
          />
          <Button label={tr.common.cancel} variant="tonal" onPress={() => setSheet(null)} full />
        </View>
      </Sheet>
      <Sheet open={sheet === 'out'} onClose={() => setSheet(null)} title={tr.profile.signOutQ}>
        <View style={{ gap: space.md }}>
          <Button
            label={tr.common.signOut}
            icon="logout"
            onPress={logout}
            state={isLoading ? 'loading' : 'idle'}
            full
          />
          <Button label={tr.common.cancel} variant="tonal" onPress={() => setSheet(null)} full />
        </View>
      </Sheet>
    </FieldPage>
  );
}

/** Who this is, then what their reports or tasks have done: the page's one headline. */
function ProfileField({
  name,
  email,
  about,
  impact,
  copied,
  onEdit,
  onShare,
}: {
  name: string;
  email: string;
  about: string;
  impact: Impact;
  copied: boolean;
  onEdit?: () => void;
  onShare: () => void;
}) {
  const tr = useT();
  const c = useTheme();
  const { beside } = useGrid();
  const facts = impact.facts?.length ? (
    <View style={[{ gap: space.sm }, beside && styles.facts]}>
      {impact.facts.map((f) => (
        <View key={f.label} style={[styles.fact, { backgroundColor: c.surface }]}>
          <Icon name={f.icon} size={24} />
          <View style={{ flex: 1 }}>
            <T v="small" muted>
              {f.label}
            </T>
            <T v="title">{f.value}</T>
          </View>
        </View>
      ))}
    </View>
  ) : null;
  return (
    <View style={{ gap: space.xxl }}>
      <View style={styles.id}>
        <View style={[styles.avatar, { backgroundColor: c.avatar }]}>
          <T v="h2" color={c.onAvatar}>
            {initialsOf(name)}
          </T>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <T v="title" numberOfLines={1}>
            {name}
          </T>
          <T v="small" muted numberOfLines={1}>
            {email}
          </T>
          <T v="small" muted numberOfLines={1}>
            {about}
          </T>
        </View>
        {impact.share ? (
          <IconButton
            icon={copied ? 'check' : 'share'}
            label={copied ? tr.detail.copied : tr.profile.shareImpact}
            onPress={onShare}
          />
        ) : null}
        {onEdit ? <IconButton icon="edit" label={tr.profile.edit} onPress={onEdit} /> : null}
      </View>
      <View style={beside ? styles.impactBeside : { gap: space.xl }}>
        <View
          accessible
          accessibilityLabel={`${impact.headline.join(' ')} ${impact.sub}`}
          style={beside && { flex: 1 }}
        >
          <T v="display" style={{ fontFamily: font.medium }}>
            {impact.headline[0]}
          </T>
          <T v="display" color={brand.sage}>
            {impact.headline[1]}
          </T>
          <T v="body" muted style={{ marginTop: space.md, maxWidth: 420 }}>
            {impact.sub}
          </T>
        </View>
        {facts}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  id: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  impactBeside: { flexDirection: 'row', alignItems: 'center', gap: 40 },
  facts: { width: '42%', maxWidth: 480 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 40 },
  settings: { gap: space.xl },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
  },
});
