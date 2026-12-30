import React, { useRef, useState } from 'react';
import { Animated, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { AuthFrame } from '@/components/AuthFrame';
import { Button } from '@/ui/Button';
import { Banner } from '@/ui/blocks';
import { Field, useShake } from '@/ui/Field';
import { Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { useT } from '@/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const { login, loginWithGoogle, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const passwordRef = useRef<TextInput>(null);
  const { style, shake } = useShake();

  const emailErr = !email.trim()
    ? tr.auth.errEmail
    : !EMAIL.test(email.trim())
      ? tr.auth.errEmailBad
      : undefined;
  const passErr = password ? undefined : tr.auth.errPassword;

  async function submit() {
    setTried(true);
    if (emailErr || passErr) return shake();
    clearError();
    try {
      await login(email.trim().toLowerCase(), password);
      setDone(true);
    } catch {
      shake();
    }
  }

  return (
    <AuthFrame
      title={tr.auth.welcome}
      sub={tr.auth.loginSub}
      onBack={() => router.replace('/(guest)')}
    >
      <Animated.View style={[{ gap: space.md }, style]}>
        {error ? <Banner icon="danger" text={error} /> : null}
        <Field
          label={tr.auth.email}
          icon="mail"
          value={email}
          onChangeText={setEmail}
          error={emailErr}
          showError={tried}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <Field
          ref={passwordRef}
          label={tr.auth.password}
          icon="lock"
          value={password}
          onChangeText={setPassword}
          error={passErr}
          showError={tried}
          secure
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Button
          label={tr.common.signIn}
          onPress={submit}
          state={done ? 'done' : isLoading ? 'loading' : 'idle'}
          full
        />
      </Animated.View>
      <View style={styles.or}>
        <View style={[styles.line, { backgroundColor: c.line }]} />
        <T v="small" muted>
          {tr.common.or}
        </T>
        <View style={[styles.line, { backgroundColor: c.line }]} />
      </View>
      <Button
        label={tr.auth.google}
        icon="google"
        variant="outline"
        onPress={() => loginWithGoogle()}
        full
      />
      <View style={styles.foot}>
        <T v="small" muted>
          {tr.auth.noAccount}
        </T>
        <Press
          onPress={() => router.push('/auth/register')}
          accessibilityRole="link"
          style={{ borderRadius: 8, padding: 4 }}
        >
          <T v="label" style={{ textDecorationLine: 'underline' }}>
            {tr.auth.create}
          </T>
        </Press>
      </View>
      <Button
        label={tr.auth.guest}
        variant="tonal"
        icon="arrowRight"
        onPress={() => router.replace('/(guest)')}
        full
      />
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1 },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
});
