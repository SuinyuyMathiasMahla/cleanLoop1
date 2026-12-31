import React, { useRef, useState } from 'react';
import { Animated, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { AuthFrame } from '@/components/AuthFrame';
import { Button } from '@/ui/Button';
import { Banner, StepBar } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Press, T } from '@/ui/core';
import { space } from '@/theme/tokens';
import { useCity } from '@/store/cityStore';
import { useT } from '@/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s\-()]{8,}$/;

/** Sign up in two short steps, so no screen is crowded. */
export default function RegisterScreen() {
  const router = useRouter();
  const tr = useT();
  const city = useCity();
  const { register, loginWithGoogle, isLoading, error, clearError } = useAuthStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [tried, setTried] = useState({ 1: false, 2: false });
  const emailRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);
  const { style, shake } = useShake();

  const err = {
    name: name.trim() ? undefined : tr.auth.errName,
    email: !email.trim()
      ? tr.auth.errEmail
      : !EMAIL.test(email.trim())
        ? tr.auth.errEmailBad
        : undefined,
    phone: !phone.trim()
      ? tr.auth.errPhone
      : !PHONE.test(phone.trim())
        ? tr.auth.errPhoneBad(city.phoneExample)
        : undefined,
    password: password.length >= 8 ? undefined : tr.auth.errShort,
    confirm: confirm && confirm === password ? undefined : tr.auth.errMatch,
  };

  function next() {
    setTried((t) => ({ ...t, 1: true }));
    if (err.name || err.email || err.phone) return shake();
    setStep(2);
  }

  async function submit() {
    setTried((t) => ({ ...t, 2: true }));
    if (err.password || err.confirm) return shake();
    clearError();
    try {
      await register(email.trim().toLowerCase(), password, name.trim(), phone.trim());
      router.push('/auth/verify');
    } catch {
      shake();
    }
  }

  return (
    <AuthFrame
      title={tr.auth.joinTitle}
      sub={tr.auth.joinSub}
      onBack={step === 2 ? () => setStep(1) : undefined}
    >
      <View style={{ gap: 8 }}>
        <StepBar count={2} at={step - 1} thin />
        <T v="small" muted>
          {tr.auth.stepOf(step, 2)} · {step === 1 ? tr.auth.stepAbout : tr.auth.stepSecure}
        </T>
      </View>
      <Animated.View style={[{ gap: space.md }, style]}>
        {error ? <Banner icon="danger" text={error} /> : null}
        {step === 1 ? (
          <>
            <Field
              label={tr.auth.name}
              icon="user"
              value={name}
              onChangeText={setName}
              error={err.name}
              showError={tried[1]}
              autoCapitalize="words"
              autoComplete="name"
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
            <Field
              ref={emailRef}
              label={tr.auth.email}
              icon="mail"
              value={email}
              onChangeText={setEmail}
              error={err.email}
              showError={tried[1]}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              returnKeyType="next"
              onSubmitEditing={() => phoneRef.current?.focus()}
            />
            <Field
              ref={phoneRef}
              label={tr.auth.phone}
              icon="phone"
              value={phone}
              onChangeText={setPhone}
              error={err.phone}
              showError={tried[1]}
              help={tr.auth.phoneHelp(city.phoneExample)}
              keyboardType="phone-pad"
              autoComplete="tel"
              returnKeyType="next"
              onSubmitEditing={next}
            />
            <Button label={tr.auth.next} icon="arrowRight" onPress={next} full />
            <Button
              label={tr.auth.google}
              icon="google"
              variant="outline"
              onPress={() => loginWithGoogle()}
              full
            />
          </>
        ) : (
          <>
            <Field
              label={tr.auth.password}
              icon="lock"
              value={password}
              onChangeText={setPassword}
              error={err.password}
              showError={tried[2]}
              help={tr.auth.passwordHelp}
              secure
              autoComplete="password-new"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
            />
            <Field
              ref={confirmRef}
              label={tr.auth.confirm}
              icon="lock"
              value={confirm}
              onChangeText={setConfirm}
              error={err.confirm}
              showError={tried[2]}
              secure
              autoComplete="password-new"
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            <Button
              label={tr.auth.createBtn}
              onPress={submit}
              state={isLoading ? 'loading' : 'idle'}
              full
            />
          </>
        )}
      </Animated.View>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <T v="small" muted>
          {tr.auth.haveAccount}
        </T>
        <Press
          onPress={() => router.replace('/auth/login')}
          accessibilityRole="link"
          style={{ borderRadius: 8, padding: 4 }}
        >
          <T v="label" style={{ textDecorationLine: 'underline' }}>
            {tr.common.signIn}
          </T>
        </Press>
      </View>
    </AuthFrame>
  );
}
