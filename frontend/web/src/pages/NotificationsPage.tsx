import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { notificationsApi } from '../services/api';
import { Button, ButtonState } from '../components/common/Button';
import { Input, Textarea } from '../components/common/Input';
import { EmptyState, LoadError } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSpinner';
import { Banner, Card, Page, PageHead, Segmented } from '../ui/blocks';
import { Icon, useShake } from '../ui/core';
import { RingMark } from '../ui/Logo';
import { ago, fmtDate, useT, validDate } from '../i18n';

interface Notification {
  notificationId: string;
  title: string;
  message: string;
  recipients?: string;
  sentAt?: string;
  createdAt?: string;
  totalCount?: number;
  readCount?: number;
}

type Recipients = 'all_citizens' | 'all_crew' | 'all_users';
const RECIPIENTS: Recipients[] = ['all_citizens', 'all_crew', 'all_users'];
const MAX = 500;
const EMPTY = { title: '', message: '', recipients: 'all_citizens' as Recipients };

export function NotificationsPage() {
  const tr = useT();
  const [form, setForm] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<ButtonState>('idle');
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<number | null>(null);
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const { shakeClass, onAnimationEnd, shake } = useShake();

  const load = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await notificationsApi.list();
      // The API has returned this list under several keys over time.
      setItems(res.data?.data ?? res.data?.notifications ?? res.data?.items ?? []);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const errs = {
    title: form.title.trim() ? undefined : tr.notify.errTitle,
    message: form.message.trim() ? undefined : tr.notify.errMessage,
  };

  const send = async () => {
    setTried(true);
    if (errs.title || errs.message) return shake();
    setState('loading');
    setSendError(null);
    setSentTo(null);
    try {
      const res = await notificationsApi.send({
        ...form,
        title: form.title.trim(),
        message: form.message.trim(),
      });
      const sent = res.data?.sent ?? 0;
      if (sent === 0) {
        setState('idle');
        setSendError(tr.notify.errNobody);
        return;
      }
      // Shown at once; the saved history replaces it on the next load.
      const now = new Date().toISOString();
      setItems((prev) => [
        {
          notificationId: Date.now().toString(),
          title: form.title,
          message: form.message,
          recipients: form.recipients,
          sentAt: now,
          createdAt: now,
          totalCount: sent,
          readCount: 0,
        },
        ...prev,
      ]);
      setState('done');
      setSentTo(sent);
      setTimeout(() => {
        setState('idle');
        setForm(EMPTY);
        setTried(false);
      }, 900);
      setTimeout(() => setSentTo(null), 5000);
    } catch {
      setState('idle');
      setSendError(tr.notify.errSend);
      shake();
    }
  };

  const recipientLabel = (r?: string) =>
    r ? ((tr.recipients as Record<string, string>)[r] ?? r) : '—';

  return (
    <Page head={<PageHead title={tr.notify.title} sub={tr.notify.sub} />}>
      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <h2 className="text-lg font-bold tracking-head">{tr.notify.compose}</h2>
            <p className="mb-5 text-sm text-muted">{tr.notify.composeSub}</p>
            <div className={clsx('space-y-5', shakeClass)} onAnimationEnd={onAnimationEnd}>
              {sentTo !== null && <Banner tone="success">{tr.notify.sent(sentTo)}</Banner>}
              {sendError && <Banner tone="error">{sendError}</Banner>}
              <div>
                <p className="mb-2 px-1 text-sm font-semibold">{tr.notify.to}</p>
                <Segmented<Recipients>
                  label={tr.notify.to}
                  value={form.recipients}
                  onChange={(recipients) => setForm((f) => ({ ...f, recipients }))}
                  options={RECIPIENTS.map((r) => ({ value: r, label: tr.recipients[r] }))}
                />
              </div>
              <Input
                label={tr.notify.fTitle}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                error={errs.title}
                showError={tried}
                hint={tr.notify.fTitleHint}
                maxLength={80}
                required
              />
              <Textarea
                label={tr.notify.fMessage}
                value={form.message}
                onChange={(e) =>
                  e.target.value.length <= MAX &&
                  setForm((f) => ({ ...f, message: e.target.value }))
                }
                rows={5}
                error={errs.message}
                showError={tried}
                counter={`${form.message.length}/${MAX}`}
                required
              />
              <Button full size="lg" icon="send" state={state} onClick={() => void send()}>
                {tr.notify.send}
              </Button>
            </div>
          </Card>

          {/* What it looks like on a phone. */}
          <div aria-label={tr.notify.preview}>
            <p className="eyebrow mb-3 px-1">{tr.notify.preview}</p>
            <div className="rounded-hero bg-black p-4 text-white">
              <div className="rounded-card bg-white/10 p-4 backdrop-blur">
                <div className="flex items-center gap-2 text-xs text-white/70">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest text-white">
                    <RingMark size={18} />
                  </span>
                  <span className="font-semibold">CleanLoop</span>
                  <span>· {tr.notify.now}</span>
                </div>
                <p className="mt-3 font-bold">{form.title || tr.notify.sampleTitle}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/80">
                  {form.message || tr.notify.sampleBody}
                </p>
              </div>
              <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-white/60">
                <Icon name="crew" size={14} />
                {recipientLabel(form.recipients)}
              </p>
            </div>
          </div>
        </div>

        <section aria-label={tr.notify.history} className="space-y-2 xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
            <div>
              <h2 className="text-lg font-bold tracking-head">{tr.notify.history}</h2>
              <p className="text-sm text-muted">{tr.notify.historySub(items.length)}</p>
            </div>

            <Button
              variant="tonal"
              size="sm"
              icon="refresh"
              isLoading={loading}
              onClick={() => void load()}
            >
              {tr.common.refresh}
            </Button>
          </div>
          {loading ? (
            <TableSkeleton rows={5} cols={3} />
          ) : loadFailed && items.length === 0 ? (
            <LoadError onRetry={() => void load()} />
          ) : items.length === 0 ? (
            <EmptyState
              icon="megaphone"
              title={tr.notify.emptyTitle}
              description={tr.notify.emptyBody}
            />
          ) : (
            <ul className="space-y-3">
              {items.map((n) => {
                const when = validDate(n.sentAt ?? n.createdAt);
                return (
                  <li key={n.notificationId} className="flex gap-4 rounded-card bg-surface p-5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bg">
                      <Icon name="megaphone" size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-xs text-muted">
                          {when ? `${fmtDate(tr, when)} · ${ago(tr, when)}` : '—'}
                        </p>
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{n.message}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {n.recipients && (
                          <span className="inline-flex h-7 items-center gap-1 rounded-full bg-sage px-2.5 text-xs font-semibold text-black">
                            <Icon name="crew" size={14} />
                            {recipientLabel(n.recipients)}
                          </span>
                        )}
                        {n.totalCount != null && (
                          <span className="inline-flex h-7 items-center rounded-full bg-bg px-2.5 text-xs font-semibold tabular-nums">
                            {tr.notify.reached(n.totalCount)}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Page>
  );
}
