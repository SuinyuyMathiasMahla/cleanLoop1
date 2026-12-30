import React, { useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { resendConfirmationCode } from '@/services/cognito';
import { AuthFrame } from '@/components/AuthFrame';
import { Button } from '@/ui/Button';
import { Banner } from '@/ui/blocks';
import { useShake } from '@/ui/Field';
import { useTheme } from '@/theme/theme';
import { font, radius, space } from '@/theme/tokens';
import { useT } from '@/i18n';

export default function VerifyScreen() {
  const router = useRouter();
  const tr = useT();
  const c = useTheme();
  const { confirmOtp, pendingEmail, isLoading, error, clearError } = useAuthStore();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [focus, setFocus] = useState(0);
  const [msg, setMsg] = useState('');
  const [resending, setResending] = useState(false);
  const [done, setDone] = useState(false);
  const inputs = useRef<(TextInput | null)[]>([]);
  const { style, shake } = useShake();

  function change(value: string, i: number) {
    const digits = value.replace(/[^0-9]/g, '');
    const next = [...otp];
    if (digits.length > 1) {
      for (let k = 0; k < 6; k++) next[k] = digits[k] ?? '';
      setOtp(next);
      inputs.current[Math.min(digits.length, 5)]?.focus();
      return;
    }
    next[i] = digits;
    setOtp(next);
    if (digits && i < 5) inputs.current[i + 1]?.focus();
  }

  async function verify() {
    const code = otp.join('');
    if (code.length !== 6) {
      setMsg(tr.auth.errCode);
      return shake();
    }
    if (!pendingEmail) {
      setMsg(tr.auth.errNoEmail);
      return shake();
    }
    setMsg('');
    clearError();
    try {
      await confirmOtp(pendingEmail, code);
      setDone(true);
      setMsg(tr.auth.verified);
      setTimeout(() => router.replace('/auth/login'), 1200);
    } catch {
      shake();
    }
  }

  async function resend() {
    if (!pendingEmail) return setMsg(tr.auth.errNoEmail);
    setResending(true);
    try {
      await resendConfirmationCode(pendingEmail);
      setMsg(tr.auth.resent);
      setOtp(['', '', '', '', '', '']);
      inputs.current[0]?.focus();
    } catch {
      setMsg(tr.common.error);
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthFrame title={tr.auth.verifyTitle} sub={tr.auth.verifySub(pendingEmail ?? '')}>
      <Animated.View style={[{ gap: space.lg }, style]}>
        {error ? <Banner icon="danger" text={error} /> : null}
        {msg ? <Banner icon={done ? 'checkCircle' : 'info'} text={msg} /> : null}
        <View style={styles.row}>
          {otp.map((d, i) => (
            <TextInput
              key={i}
              ref={(r) => {
                inputs.current[i] = r;
              }}
              value={d}
              onChangeText={(v) => change(v, i)}
              onKeyPress={({ nativeEvent }) => {
                if (nativeEvent.key === 'Backspace' && !otp[i] && i > 0)
                  inputs.current[i - 1]?.focus();
              }}
              onFocus={() => setFocus(i)}
              keyboardType="number-pad"
              maxLength={6}
              selectTextOnFocus
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              accessibilityLabel={`${i + 1} / 6`}
              style={[
                styles.box,
                {
                  color: c.ink,
                  borderColor: focus === i ? c.primary : c.line,
                  borderWidth: focus === i ? 2 : 1.5,
                  backgroundColor: c.bg,
                },
                Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
              ]}
            />
          ))}
        </View>
        <Button
          label={tr.auth.verify}
          onPress={verify}
          state={done ? 'done' : isLoading ? 'loading' : 'idle'}
          full
        />
        <Button
          label={resending ? tr.auth.resending : tr.auth.resend}
          variant="tonal"
          onPress={resend}
          state={resending ? 'loading' : 'idle'}
          full
        />
      </Animated.View>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  box: {
    flex: 1,
    minWidth: 0,
    maxWidth: 56,
    height: 64,
    borderRadius: radius.md,
    textAlign: 'center',
    fontFamily: font.heavy,
    fontSize: 26,
  },
});
