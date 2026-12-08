import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Button, ButtonState, IconButton } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Banner } from '../ui/blocks';
import { Icon, IconName, useShake } from '../ui/core';
import { RingMark, Wordmark } from '../ui/Logo';
import { LangSwitch, ThemeSwitch } from '../components/layout/AdminLayout';
import { useT } from '../i18n';
import fako from '../assets/fako.jpg';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STEPS: IconName[] = ['camera', 'crew', 'checkCircle'];

export function LoginPage() {
  const tr = useT();
  const navigate = useNavigate();
  const { login, isLoading, error, user, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<ButtonState>('idle');
  const { shakeClass, onAnimationEnd, shake } = useShake();

  useEffect(() => {
    if (user && state === 'idle') navigate('/dashboard', { replace: true });
  }, [user, navigate, state]);

  useEffect(() => () => clearError(), [clearError]);

  const errs = {
    email: !email.trim()
      ? tr.login.errEmail
      : !EMAIL.test(email.trim())
        ? tr.login.errEmailBad
        : undefined,
    password: password ? undefined : tr.login.errPassword,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setTried(true);
    if (errs.email || errs.password) return shake();
    try {
      setState('loading');
      await login(email.trim(), password);
      setState('done');
      setTimeout(() => navigate('/dashboard', { replace: true }), 650);
    } catch {
      setState('idle');
      shake();
    }
  };

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[1.05fr_1fr]">
      <aside
        className="relative flex min-h-[260px] flex-col justify-between overflow-hidden bg-forest bg-cover bg-center p-6 text-white sm:p-10 lg:min-h-screen lg:p-12"
        style={{
          backgroundImage: `linear-gradient(rgba(12,24,16,.55), rgba(12,24,16,.78)), url(${fako})`,
        }}
      >
        <div className="flex items-center gap-3">
          <RingMark size={36} className="text-white" />
          <Wordmark size={24} />
        </div>
        <div className="max-w-lg">
          <p className="overline mb-3 !text-sage">{tr.login.place}</p>
          <h2 className="text-[36px] font-extrabold leading-[1.02] tracking-display sm:text-[48px]">
            {tr.login.hero}
          </h2>
          <ol className="mt-8 hidden space-y-4 lg:block">
            {tr.login.steps.map((s, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/12 backdrop-blur">
                  <Icon name={STEPS[i]} size={22} />
                </span>
                <div>
                  <p className="text-base font-bold">{s.title}</p>
                  <p className="text-sm text-white/75">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <p className="hidden text-xs text-white/55 lg:block">{tr.login.credit}</p>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex justify-end gap-2">
          <LangSwitch />
          <ThemeSwitch />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <form
            onSubmit={submit}
            noValidate
            className={`w-full max-w-sm ${shakeClass}`}
            onAnimationEnd={onAnimationEnd}
          >
            <h1 className="text-[40px] font-extrabold leading-[1.02] tracking-display">
              {tr.login.title}
            </h1>
            <p className="mt-3 text-base text-muted">{tr.login.sub}</p>

            {error && (
              <div className="mt-6">
                <Banner tone="error">{error}</Banner>
              </div>
            )}

            <div className="mt-8 space-y-5">
              <Input
                label={tr.login.email}
                type="email"
                icon="mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errs.email}
                showError={tried}
                autoComplete="email"
                autoFocus
                required
              />
              <Input
                label={tr.login.password}
                type={show ? 'text' : 'password'}
                icon="lock"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errs.password}
                showError={tried}
                autoComplete="current-password"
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
              <Button
                type="submit"
                size="lg"
                full
                state={state === 'idle' && isLoading ? 'loading' : state}
              >
                {tr.login.submit}
              </Button>
            </div>

            <p className="mt-8 flex items-start gap-2 text-sm text-muted">
              <Icon name="shield" size={18} className="mt-0.5" />
              {tr.login.note}
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
