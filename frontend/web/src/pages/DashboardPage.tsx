import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { Report, ReportStatus, useReportStore } from '../store/reportStore';
import { ReportMap, MapLegend } from '../components/map/ReportMap';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { ReportTypeIcon } from '../components/common/ReportTypeIcon';
import { tasksApi, crewApi } from '../services/api';
import { Avatar, Bar, Banner, Card, CardHead, Chip, Page, PageHead } from '../ui/blocks';
import { Icon, Tip } from '../ui/core';
import { ago, fmtDate, typeLabel, useT, validDate } from '../i18n';
import { crewMonth, CrewMonth } from '../utils/crewStats';

const COLUMNS: ReportStatus[] = ['pending', 'assigned', 'in_progress', 'resolved'];
const PER_COLUMN = 4;
const COORDS = /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/;

export function DashboardPage() {
  const tr = useT();
  const navigate = useNavigate();
  const { reports, isLoading, error, fetchReports, setSelectedReport } = useReportStore();
  const [updated, setUpdated] = useState(new Date());
  const [crew, setCrew] = useState<CrewMonth[]>([]);
  const [crewLoading, setCrewLoading] = useState(true);
  const [ward, setWard] = useState<string | null>(null);

  const load = async () => {
    setCrewLoading(true);
    try {
      const [, tasksRes, crewRes] = await Promise.all([
        fetchReports(),
        tasksApi.list({ limit: 500 }),
        crewApi.list(),
      ]);
      setCrew(crewMonth(crewRes.data.crew ?? [], tasksRes.data.tasks ?? [], new Date()));
    } catch {
      setCrew([]);
    } finally {
      setCrewLoading(false);
      setUpdated(new Date());
    }
  };

  useEffect(() => {
    void load();
    // Load once on open; Refresh reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Some records hold coordinates in `ward`; only real ward names become chips.
  const wards = useMemo(
    () =>
      [
        ...new Set(reports.map((r) => r.ward).filter((w): w is string => !!w && !COORDS.test(w))),
      ].sort(),
    [reports],
  );
  const shown = ward ? reports.filter((r) => r.ward === ward) : reports;
  const time = (v?: string) => validDate(v)?.getTime() ?? 0;
  const byStatus = (s: ReportStatus) =>
    shown.filter((r) => r.status === s).sort((a, b) => time(b.createdAt) - time(a.createdAt));
  const total = shown.length;
  const cleaned = byStatus('resolved').length;
  const waiting = byStatus('pending').length;
  const cleanedPct = total ? Math.round((cleaned / total) * 100) : 0;

  const open = (r: Report) => {
    setSelectedReport(r);
    navigate('/reports');
  };

  const fresh = !isLoading && !error && reports.length === 0;

  return (
    <Page>
      <PageHead
        overline={fmtDate(tr, new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}
        title={tr.board.title}
        sub={
          isLoading
            ? tr.common.loading
            : error && reports.length === 0
              ? tr.common.loadFailed
              : fresh
                ? tr.board.subFresh
                : waiting
                  ? tr.board.subWaiting(waiting)
                  : tr.board.subClear
        }
        actions={
          <>
            <Tip label={tr.common.updated(ago(tr, updated))}>
              <Button
                variant="tonal"
                size="sm"
                icon="refresh"
                isLoading={isLoading}
                onClick={() => void load()}
              >
                {tr.common.refresh}
              </Button>
            </Tip>
            <Link
              to="/tasks?new=1"
              className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-on"
            >
              <Icon name="plus" size={18} />
              {tr.board.newTask}
            </Link>
          </>
        }
      />

      {error && (
        <Banner
          tone="error"
          action={
            <Button size="sm" variant="tonal" onClick={() => void load()}>
              {tr.common.retry}
            </Button>
          }
        >
          {tr.common.error}
        </Banner>
      )}

      {wards.length > 0 && (
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
          role="group"
          aria-label={tr.board.wards}
        >
          <Chip
            label={tr.board.allWards}
            on={!ward}
            count={reports.length}
            onClick={() => setWard(null)}
            icon="city"
          />
          {wards.map((w) => (
            <Chip
              key={w}
              label={w}
              on={ward === w}
              count={reports.filter((r) => r.ward === w).length}
              onClick={() => setWard(w)}
            />
          ))}
        </div>
      )}

      {/* Hero: the one number that matters, then the four steps. */}
      {!(error && reports.length === 0) && (
        <section className="overflow-hidden rounded-hero bg-hero p-6 text-hero-on sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-end">
            {fresh ? (
              // A fresh council: how a report will travel, instead of a row of zeros.
              <div>
                <p className="text-sm font-semibold text-white/75">{tr.board.heroFreshOver}</p>
                <p className="mt-2 text-[40px] font-extrabold leading-[1.02] tracking-display sm:text-[48px]">
                  {tr.board.heroFreshTitle}
                </p>
                <p className="mt-3 text-base text-white/80">{tr.board.heroFresh}</p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-white/75">
                  {ward ? tr.board.cleanedIn(ward) : tr.board.cleanedAll}
                </p>
                {isLoading ? (
                  <div className="mt-3 h-16 w-40 animate-pulse rounded-field bg-white/15" />
                ) : (
                  <p className="mt-2 text-[64px] font-extrabold leading-none tracking-display tabular-nums sm:text-[80px]">
                    {`${cleanedPct}%`}
                  </p>
                )}
                <p className="mt-3 text-base text-white/80">{tr.board.heroOf(cleaned, total)}</p>
                <Bar value={cleanedPct} tone="light" className="mt-5 max-w-sm" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {COLUMNS.map((s, i) => (
                <Tip key={s} label={tr.board.stepTip[s]} className="block h-full">
                  <a
                    href={`#col-${s}`}
                    className="press flex h-full w-full flex-col justify-between rounded-card bg-white/10 p-4 text-left hover:bg-white/15"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-white/70">
                      {i + 1}. {tr.status[s]}
                    </p>
                    {fresh ? (
                      <p className="mt-2 text-sm leading-snug text-white/85">
                        {tr.board.stepTip[s]}
                      </p>
                    ) : (
                      <p className="mt-2 text-[32px] font-extrabold leading-none tabular-nums">
                        {isLoading ? '–' : byStatus(s).length}
                      </p>
                    )}
                  </a>
                </Tip>
              ))}
            </div>
          </div>
        </section>
      )}

      {fresh ? (
        <Card>
          <EmptyState
            icon="camera"
            title={tr.board.emptyTitle}
            description={tr.board.emptyBody}
            action={
              <Link
                to="/crew"
                className="press inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-on"
              >
                <Icon name="userPlus" size={20} />
                {tr.board.emptyAction}
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((s) => {
            const items = byStatus(s);
            return (
              <section
                key={s}
                id={`col-${s}`}
                className="flex flex-col rounded-card bg-surface p-3"
                aria-label={tr.status[s]}
              >
                <div className="flex items-center justify-between px-2 pb-3 pt-1">
                  <h2 className="text-base font-bold">{tr.status[s]}</h2>
                  <span className="rounded-full bg-bg px-2.5 py-0.5 text-sm font-bold tabular-nums">
                    {items.length}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2">
                  {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="skeleton h-[76px] rounded-field" />
                    ))
                  ) : items.length === 0 ? (
                    <p className="px-2 py-6 text-center text-sm text-muted">
                      {tr.board.colEmpty[s]}
                    </p>
                  ) : (
                    items.slice(0, PER_COLUMN).map((r) => (
                      <button
                        key={r.reportId}
                        type="button"
                        onClick={() => open(r)}
                        className="press flex w-full items-center gap-3 rounded-field bg-bg p-2.5 text-left"
                      >
                        {r.photoUrl ? (
                          <img
                            src={r.photoUrl}
                            alt=""
                            loading="lazy"
                            className="h-14 w-14 shrink-0 rounded-[12px] object-cover"
                          />
                        ) : (
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] bg-surface2">
                            <ReportTypeIcon type={r.type} size={22} />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-semibold leading-tight">
                            {r.address || typeLabel(tr, r.type)}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {typeLabel(tr, r.type)} · {ago(tr, r.createdAt)}
                          </span>
                          {s !== 'pending' && r.assignedCrewName && (
                            <span className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium">
                              <Icon name="crew" size={14} />
                              {r.assignedCrewName}
                            </span>
                          )}
                        </span>
                      </button>
                    ))
                  )}
                </div>
                {items.length > PER_COLUMN && (
                  <Link
                    to="/reports"
                    className="press mt-2 rounded-full py-2 text-center text-sm font-semibold hover:bg-bg"
                  >
                    {tr.board.more(items.length - PER_COLUMN)}
                  </Link>
                )}
              </section>
            );
          })}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <Card flush className="overflow-hidden xl:col-span-3">
          <CardHead
            icon="map"
            title={tr.board.map}
            sub={tr.board.mapSub}
            action={
              <Link
                to="/reports"
                className="press inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold hover:bg-bg"
              >
                {tr.common.seeAll}
                <Icon name="arrowRight" size={18} />
              </Link>
            }
          />
          <div className="relative m-3 mt-2 h-[420px] overflow-hidden rounded-[20px]">
            {isLoading ? (
              <div className="skeleton h-full w-full rounded-[20px]" />
            ) : (
              <>
                <ReportMap reports={shown} onViewReport={open} />
                {shown.some((r) => r.lat && r.lng) ? (
                  <MapLegend />
                ) : (
                  <div className="absolute inset-x-3 bottom-3 z-[402] flex items-center gap-3 rounded-field bg-white/95 px-4 py-3 text-sm font-semibold text-black shadow-float">
                    <Icon name="pin" size={20} />
                    {tr.board.mapEmpty}
                  </div>
                )}
              </>
            )}
          </div>
        </Card>

        <Card flush className="xl:col-span-2">
          <CardHead
            icon="medal"
            title={tr.board.crew}
            sub={tr.board.crewSub(fmtDate(tr, new Date(), { month: 'long', year: 'numeric' }))}
          />
          {crewLoading ? (
            <div className="space-y-4 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="skeleton h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-3 w-1/3" />
                    <div className="skeleton h-2 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : crew.length === 0 ? (
            <EmptyState
              icon="crew"
              title={tr.board.crewEmpty}
              description={tr.board.crewEmptyBody}
            />
          ) : crew.every((m) => m.completed === 0) ? (
            <EmptyState
              icon="medal"
              title={tr.board.crewQuiet}
              description={tr.board.crewQuietBody(crew.length)}
            />
          ) : (
            <ul className="space-y-2 p-3">
              {crew.map((m) => (
                <li
                  key={m.crewId}
                  className="flex items-center gap-3 rounded-field bg-bg px-3 py-3"
                >
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-sm font-semibold">{m.name}</p>
                      <p className="shrink-0 text-sm">
                        <span className="text-lg font-extrabold tabular-nums">{m.completed}</span>{' '}
                        <span className="text-muted">{tr.board.done}</span>
                      </p>
                    </div>
                    {m.rate === null ? (
                      <p className="mt-1 text-xs text-muted">{tr.board.noTasks}</p>
                    ) : (
                      <Tip label={tr.board.rateTip} className="mt-2 flex w-full items-center gap-3">
                        <Bar value={m.rate} className="flex-1" />
                        <span
                          className={clsx(
                            'w-20 shrink-0 text-right text-xs font-semibold tabular-nums',
                          )}
                        >
                          {tr.board.onTime(m.rate)}
                        </span>
                      </Tip>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
