import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { crewApi, tasksApi } from '../services/api';
import { Button, IconButton } from '../components/common/Button';
import { EmptyState, LoadError } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSpinner';
import { Avatar, Banner, Bar, NumberTile, Page, PageHead, Table, Td } from '../ui/blocks';
import { Tip } from '../ui/core';
import { fmtDate, useT } from '../i18n';
import { crewRows, CrewLike, monthKey, shiftMonth, TaskLike } from '../utils/crewStats';
import type { ExportDoc } from '../export';
import { ExportMenu } from '../export/ExportMenu';

// A month's report opens on the 28th of the next month, once late completions are in.
const RELEASE_DAY = 28;
const releaseDateFor = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, RELEASE_DAY);
};

type Member = CrewLike & { email: string };

export function CrewStatisticsPage() {
  const tr = useT();
  const [crew, setCrew] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<TaskLike[]>([]);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [exportError, setExportError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [c, t] = await Promise.all([crewApi.list(), tasksApi.list({ limit: 500 })]);
      setCrew(c.data.crew ?? []);
      setTasks(t.data.tasks ?? []);
    } catch {
      setError(tr.stats.errLoad);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo(() => crewRows(crew, tasks, month), [crew, tasks, month]);
  const completed = rows.reduce((n, r) => n + r.completed, 0);
  const resolved = rows.reduce((n, r) => n + r.reportsResolved, 0);
  const onTime = rows.reduce((n, r) => n + r.onTime, 0);
  const rate = completed ? Math.round((onTime / completed) * 100) : null;
  const most = Math.max(1, ...rows.map((r) => r.completed));
  const release = releaseDateFor(month);
  const canDownload = new Date() >= release;
  const thisMonth = monthKey(new Date());
  const monthLabel = fmtDate(tr, new Date(`${month}-01T00:00:00`), {
    month: 'long',
    year: 'numeric',
  });

  const build = (): ExportDoc => ({
    file: `cleanloop-crew-work-${month}`,
    title: tr.stats.title,
    scope: monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1),
    facts: [
      { label: tr.stats.completed, value: String(completed) },
      { label: tr.stats.resolved, value: String(resolved) },
      { label: tr.stats.onTime, value: rate === null ? tr.stats.noneYet : `${rate}%` },
    ],
    columns: [
      { label: tr.stats.colMember, width: 28 },
      { label: tr.stats.colEmail, width: 32, under: true },
      { label: tr.stats.colAssigned, width: 14, kind: 'number' },
      { label: tr.stats.colCompleted, width: 14, kind: 'number' },
      { label: tr.stats.colResolved, width: 14, kind: 'number' },
      { label: tr.stats.colOnTime, width: 14, kind: 'number' },
      { label: tr.stats.colRate, width: 16, kind: 'percent' },
    ],
    rows: rows.map((r) => [
      r.member.name,
      r.member.email,
      r.assigned,
      r.completed,
      r.reportsResolved,
      r.onTime,
      r.rate,
    ]),
  });

  return (
    <Page>
      <PageHead
        title={tr.stats.title}
        sub={tr.stats.sub}
        actions={
          <>
            <div className="flex items-center gap-1 rounded-full bg-surface p-1">
              <IconButton
                icon="chevronLeft"
                label={tr.stats.prevMonth}
                size="sm"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
              />
              <span className="min-w-[132px] text-center text-sm font-bold capitalize">
                {monthLabel}
              </span>
              <IconButton
                icon="chevronRight"
                label={tr.stats.nextMonth}
                size="sm"
                disabled={month >= thisMonth}
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
              />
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
            <Tip
              show={!canDownload}
              label={tr.stats.lockedTip(fmtDate(tr, release, { day: 'numeric', month: 'long' }))}
            >
              <ExportMenu
                variant="primary"
                build={build}
                onError={setExportError}
                locked={!canDownload}
                disabled={rows.length === 0}
              />
            </Tip>
          </>
        }
      />

      {exportError && <Banner tone="error">{exportError}</Banner>}
      {!canDownload && (
        <Banner tone="warn">
          {tr.stats.locked(
            monthLabel,
            fmtDate(tr, release, { day: 'numeric', month: 'long', year: 'numeric' }),
          )}
        </Banner>
      )}

      {(loading || completed > 0) && (
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberTile label={tr.stats.completed} value={completed} loading={loading} strong />
          <NumberTile label={tr.stats.resolved} value={resolved} loading={loading} />
          <NumberTile
            label={tr.stats.onTime}
            value={rate === null ? '–' : `${rate}%`}
            loading={loading}
            tip={tr.stats.rateTip}
            hint={rate === null ? tr.stats.noneYet : undefined}
          />
        </div>
      )}

      <section aria-label={monthLabel} className="space-y-3">
        <div>
          <h2 className="text-lg font-bold capitalize tracking-head">{monthLabel}</h2>
          <p className="text-sm text-muted">{tr.stats.ranked}</p>
        </div>
        {loading ? (
          <TableSkeleton rows={5} cols={7} />
        ) : error ? (
          <LoadError onRetry={() => void load()} />
        ) : rows.length === 0 ? (
          <EmptyState icon="crew" title={tr.stats.emptyTitle} description={tr.stats.emptyBody} />
        ) : rows.every((r) => r.assigned === 0 && r.completed === 0) ? (
          <EmptyState
            icon="medal"
            title={tr.stats.quietTitle(monthLabel)}
            description={tr.stats.quietBody}
          />
        ) : (
          <Table
            head={[
              tr.stats.colMember,
              tr.stats.colAssigned,
              tr.stats.colCompleted,
              tr.stats.colResolved,
              tr.stats.colOnTime,
              tr.stats.colRate,
            ]}
          >
            {rows.map((r, i) => {
              const podium = r.completed > 0 && i < 3;
              return (
                <tr key={r.member.crewId}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <span
                        className={clsx(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums',
                          podium
                            ? i === 0
                              ? 'bg-hero text-hero-on'
                              : 'bg-sage text-black'
                            : 'text-muted',
                        )}
                      >
                        {i + 1}
                      </span>
                      <Avatar name={r.member.name} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.member.name}</p>
                        <p className="truncate text-xs text-muted">{r.member.email}</p>
                      </div>
                    </div>
                  </Td>
                  <Td className="tabular-nums">{r.assigned}</Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="w-6 text-base font-extrabold tabular-nums">
                        {r.completed}
                      </span>
                      <Bar value={(r.completed / most) * 100} className="w-24" />
                    </div>
                  </Td>
                  <Td className="tabular-nums">{r.reportsResolved}</Td>
                  <Td className="tabular-nums">{r.onTime}</Td>
                  <Td>
                    {r.rate === null ? (
                      <span className="text-xs text-muted">{tr.stats.noneYet}</span>
                    ) : (
                      <div className="flex items-center gap-3">
                        <Bar value={r.rate} className="w-20" />
                        <span className="w-10 text-xs font-semibold tabular-nums">{r.rate}%</span>
                      </div>
                    )}
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </section>
    </Page>
  );
}
