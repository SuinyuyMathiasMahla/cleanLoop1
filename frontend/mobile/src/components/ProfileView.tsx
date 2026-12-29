import React, { useCallback, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { profileApi, getApiErrorMessage, AlertPrefs } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { BackHeader, Screen } from '@/ui/Screen';
import { Button } from '@/ui/Button';
import { Banner, Group, Row, Segmented, Sheet, ToggleRow } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Icon, T } from '@/ui/core';
import { HowCard } from './home';
import { useTheme, useThemeStore } from '@/theme/theme';
import { font, radius, space } from '@/theme/tokens';
import { useLangStore, useT } from '@/i18n';
import { initialsOf } from '@/utils/format';

export interface Impact {
  headline: [string, string];
  sub: string;
  chips?: string[];
}

/** Profile, "impact card": what the person has done, language near the top, three lists. */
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
  const c = useTheme();
  const { user, logout, isLoading, updateUser } = useAuthStore();
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const pref = useThemeStore((s) => s.pref);
  const cycleTheme = useThemeStore((s) => s.cycle);
  const [phone, setPhone] = useState('');
  const [sheet, setSheet] = useState<
    'edit' | 'how' | 'privacy' | 'council' | 'out' | 'delete' | null
  >(null);
  const [alerts, setAlerts] = useState<AlertPrefs>({ community: true, tasks: true });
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

  function chooseLang(next: 'en' | 'fr') {
    setLang(next);
    // Best effort: the screen changes at once; the saved choice only steers push messages
    profileApi.update({ language: next }).catch(() => {});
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
      ? tr.profile.phoneBad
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

  const themeLabel = {
    system: tr.theme.systemShort,
    light: tr.theme.lightShort,
    dark: tr.theme.darkShort,
  }[pref];

  return (
    <Screen header={<BackHeader title={tr.profile.title} />}>
      <View style={{ gap: space.xl }}>
        <View style={styles.id}>
          <View style={[styles.avatar, { backgroundColor: c.avatar }]}>
            <T v="h2" color={c.onAvatar}>
              {initialsOf(user.name)}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="h2" numberOfLines={1}>
              {user.name}
            </T>
            <T v="small" muted>
              {since}
            </T>
          </View>
        </View>

        <View
          style={[styles.impact, { backgroundColor: c.hero }]}
          accessible
          accessibilityLabel={`${impact.headline.join(' ')} ${impact.sub}`}
        >
          <T v="display" color={c.onHero} style={{ fontFamily: font.medium }}>
            {impact.headline[0]}
          </T>
          <T v="display" color={c.onHero}>
            {impact.headline[1]}
          </T>
          <T v="small" color={c.onHero} style={{ marginTop: 10, opacity: 0.88 }}>
            {impact.sub}
          </T>
          {impact.chips?.length ? (
            <View style={styles.chips}>
              {impact.chips.map((w) => (
                <View key={w} style={styles.chip}>
                  <Icon name="pin" size={14} color={c.onHero} />
                  <T v="caption" color={c.onHero}>
                    {w}
                  </T>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <Segmented
          label={tr.profile.language}
          value={lang}
          onChange={chooseLang}
          options={[
            { key: 'en', label: 'English', icon: 'language' },
            { key: 'fr', label: 'Français' },
          ]}
        />

        <Group title={tr.profile.you}>
          <Row
            icon="user"
            label={tr.profile.name}
            value={user.name}
            onPress={citizen ? openEdit : undefined}
          />
          {citizen ? (
            <Row
              icon="phone"
              label={tr.profile.phone}
              value={phone || tr.profile.notAdded}
              onPress={openEdit}
            />
          ) : null}
          <Row icon="mail" label={tr.profile.email} value={user.email} chevron={false} />
        </Group>
        {!citizen ? <Banner text={tr.profile.adminMade} /> : null}

        <Group title={tr.profile.app}>
          <Row
            icon={pref === 'dark' ? 'moon' : pref === 'light' ? 'sun' : 'system'}
            label={tr.profile.theme}
            value={themeLabel}
            onPress={cycleTheme}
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

        <Group title={tr.profile.help}>
          {citizen ? (
            <Row icon="info" label={tr.profile.how} onPress={() => setSheet('how')} />
          ) : null}
          <Row icon="shield" label={tr.profile.privacy} onPress={() => setSheet('privacy')} />
          <Row icon="city" label={tr.profile.council} onPress={() => setSheet('council')} />
        </Group>

        <Button
          label={tr.common.signOut}
          icon="logout"
          variant="outline"
          onPress={() => setSheet('out')}
          full
        />
        {citizen ? (
          <Button
            label={tr.profile.deleteAccount}
            icon="trash"
            variant="tonal"
            onPress={() => {
              setDeleteError('');
              setDeleteState('idle');
              setSheet('delete');
            }}
            full
          />
        ) : null}
        <T v="caption" muted center>
          {tr.profile.version}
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
        <T v="body">{tr.profile.privacyBody}</T>
      </Sheet>
      <Sheet open={sheet === 'council'} onClose={() => setSheet(null)} title={tr.profile.council}>
        <T v="body">{tr.profile.councilBody}</T>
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
    </Screen>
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
  impact: { borderRadius: radius.card + 2, padding: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(167,185,160,0.24)',
  },
});
