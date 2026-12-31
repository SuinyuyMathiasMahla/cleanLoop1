import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Button, ButtonState, IconButton } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Banner } from '../ui/blocks';
import { Icon, useShake } from '../ui/core';
import { RingMark, Wordmark } from '../ui/Logo';
import { LangSwitch, ThemeSwitch } from '../ui/Switchers';
import { useT } from '../i18n';
import fako from '../assets/fako.jpg';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg md:grid md:grid-cols-[0.8fr_1fr]">
      {/* The city on its own: names and words stand beside the picture, never on it. */}
      <aside className="relative hidden bg-forest md:block">
        <img src={fako} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <p className="absolute bottom-4 left-4 rounded-full bg-white px-3 py-1 text-xs text-black">
          {tr.login.credit}
        </p>
      </aside>

      <main className="flex flex-1 flex-col">
        <header className="flex h-16 items-center gap-2 px-5 max-md:field sm:px-10">
          <div className="flex items-center gap-2 md:hidden">
            <RingMark size={26} />
            <Wordmark size={21} />
          </div>
          <div className="ml-auto flex gap-2">
            <LangSwitch />
            <ThemeSwitch />
          </div>
        </header>
        <div className="flex flex-1 flex-col md:justify-center md:px-8 md:pb-16">
          <form
            onSubmit={submit}
            noValidate
            className={`w-full md:mx-auto md:max-w-md ${shakeClass}`}
            onAnimationEnd={onAnimationEnd}
          >
            <div className="rounded-b-hero px-5 pb-8 pt-4 max-md:field sm:px-10 md:p-0">
              <div className="mx-auto w-full max-w-md md:mx-0">
                <div className="mb-8 hidden items-center gap-3 md:flex">
                  <RingMark size={36} />
                  <Wordmark size={26} />
                </div>
                <h1 className="text-[36px] font-extrabold leading-[1.02] tracking-display md:text-[44px]">
                  {tr.login.title}
                </h1>
                <p className="mt-3 text-base text-muted">{tr.login.sub}</p>
              </div>
            </div>
            <div className="mx-auto w-full max-w-md px-5 sm:px-0">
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
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
