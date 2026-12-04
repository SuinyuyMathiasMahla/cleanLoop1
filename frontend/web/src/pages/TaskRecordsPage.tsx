import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { crewApi, reportsApi, tasksApi } from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSpinner';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/Input';
import { Avatar, Banner, Card, NumberTile, Page, PageHead, Table, Td } from '../ui/blocks';
import { Icon, shortId } from '../ui/core';
import { fmtDateTime, typeLabel, useT } from '../i18n';

type TaskRecord = {
  taskId: string;
  title: string;
  description?: string;
  status: string;
  reportIds?: string[];
  crewLeadId?: string;
  crewIds?: string[];
  crewMemberIds?: string[];
  companionAttendance?: { userId: string; name: string; present: boolean; markedAt: string }[];
  scheduledAt?: string;
  dueAt?: string;
  createdAt?: string;
  completedAt?: string;
};

type ReportRecord = {
  reportId: string;
  type?: string;
  address?: string;
  status?: string;
  submitterName?: string;
  createdAt?: string;
};

type CrewRecord = { crewId: string; name: string; email?: string };

const STATUSES = ['scheduled', 'assigned', 'in_progress', 'completed', 'cancelled'];

/** Follow the API's cursor until every page is loaded, stopping on a repeated cursor. */
async function fetchAll<T>(
  list: (p: Record<string, unknown>) => Promise<{ data: Record<string, unknown> }>,
  key: string,
): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let lastKey: string | undefined;
  do {
    const { data } = await list({ limit: 500, ...(lastKey ? { lastKey } : {}) });
    items.push(...((data[key] as T[] | undefined) ?? []));
    const next = data.nextKey as string | null | undefined;
    if (next && seen.has(next))
      throw new Error(`Pagination for ${key} returned a repeated cursor.`);
    if (next) seen.add(next);
    lastKey = next ?? undefined;
  } while (lastKey);
  return items;
}

export function TaskRecordsPage() {
  const tr = useT();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [crew, setCrew] = useState<CrewRecord[]>([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [t, r, c] = await Promise.all([
        fetchAll<TaskRecord>(tasksApi.list, 'tasks'),
        fetchAll<ReportRecord>(reportsApi.list, 'reports'),
        crewApi.list(),
      ]);
      setTasks(t);
      setReports(r);
      setCrew(c.data.crew ?? []);
    } catch {
      setError(tr.records.errLoad);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reportsById = useMemo(() => new Map(reports.map((r) => [r.reportId, r])), [reports]);
  const crewById = useMemo(() => new Map(crew.map((m) => [m.crewId, m])), [crew]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...tasks]
      .sort(
        (a, b) =>
          new Date(b.createdAt ?? b.scheduledAt ?? 0).getTime() -
          new Date(a.createdAt ?? a.scheduledAt ?? 0).getTime(),
      )
      .filter((t) => !status || t.status === status)
      .filter((t) => {
        if (!q) return true;
        const linked = (t.reportIds ?? [])
          .map((id) => reportsById.get(id))
          .filter(Boolean) as ReportRecord[];
        const names = (t.crewIds ?? t.crewMemberIds ?? [])
          .map((id) => crewById.get(id)?.name ?? id)
          .join(' ');
        const lead = t.crewLeadId ? (crewById.get(t.crewLeadId)?.name ?? t.crewLeadId) : '';
        return [
          t.title,
          t.description,
          t.taskId,
          lead,
          names,
          ...linked.flatMap((r) => [r.address, r.submitterName, r.type, r.reportId]),
        ].some((v) => v?.toLowerCase().includes(q));
      });
  }, [tasks, reportsById, crewById, status, search]);

  const completed = tasks.filter((t) => t.status === 'completed').length;
  const linkedCount = tasks.reduce((n, t) => n + (t.reportIds?.length ?? 0), 0);
  const filtered = !!(search || status);

  return (
    <Page>
      <PageHead
        title={tr.records.title}
        sub={tr.records.sub}
        actions={
          <Button
            variant="tonal"
            size="sm"
            icon="refresh"
            isLoading={loading}
            onClick={() => void load()}
          >
            {tr.common.refresh}
          </Button>
        }
      />

      {error && (
        <Banner
          tone="error"
          action={
            <Button variant="tonal" size="sm" onClick={() => void load()}>
              {tr.common.retry}
            </Button>
          }
        >
          {error}
        </Banner>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <NumberTile label={tr.records.tasks} value={tasks.length} loading={loading} />
        <NumberTile label={tr.records.linked} value={linkedCount} loading={loading} />
        <NumberTile label={tr.records.completed} value={completed} loading={loading} strong />
      </div>

      <Card flush className="overflow-hidden">
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-head">{tr.records.activity}</h2>
            <p className="text-sm text-muted">{tr.records.shown(rows.length)}</p>
          </div>
          <div className="grid gap-3 sm:w-[520px] sm:grid-cols-[3fr_2fr]">
            <Input
              label={tr.records.search}
              icon="search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              label={tr.records.status}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              placeholder={tr.common.all}
              options={STATUSES.map((s) => ({
                value: s,
                label: (tr.status as Record<string, string>)[s],
              }))}
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="document"
            title={filtered ? tr.records.noMatch : tr.records.emptyTitle}
            description={filtered ? tr.records.noMatchBody : tr.records.emptyBody}
          />
        ) : (
          <Table
            head={[
              tr.records.colTask,
              tr.records.colReports,
              tr.records.colLead,
              tr.records.colCompanions,
              tr.records.colWhen,
              tr.records.colStatus,
            ]}
            minWidth={1080}
          >
            {rows.map((t) => {
              const linked = (t.reportIds ?? [])
                .map((id) => reportsById.get(id))
                .filter(Boolean) as ReportRecord[];
              const companionIds = [...new Set(t.crewIds ?? t.crewMemberIds ?? [])].filter(
                (id) => id !== t.crewLeadId,
              );
              const lead = t.crewLeadId ? crewById.get(t.crewLeadId) : undefined;
              const attendance = new Map((t.companionAttendance ?? []).map((a) => [a.userId, a]));
              return (
                <tr key={t.taskId} className="align-top transition-colors hover:bg-bg/60">
                  <Td className="max-w-[220px] !align-top">
                    <p className="font-semibold">{t.title || tr.records.untitled}</p>
                    {t.description && (
                      <p className="mt-1 truncate text-xs text-muted">{t.description}</p>
                    )}
                    <p className="mt-1 font-mono text-[11px] text-muted">#{shortId(t.taskId, 8)}</p>
                  </Td>
                  <Td className="max-w-[340px] !align-top">
                    {linked.length ? (
                      <div className="space-y-3">
                        {linked.map((r) => (
                          <div key={r.reportId} className="border-l-[3px] border-sage pl-3">
                            <p className="truncate font-medium">
                              {r.address || typeLabel(tr, r.type) || `#${shortId(r.reportId)}`}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {tr.records.sentBy(r.submitterName || tr.common.community)}
                            </p>
                            <p className="text-[11px] text-muted">{fmtDateTime(tr, r.createdAt)}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">{tr.records.noReport}</span>
                    )}
                  </Td>
                  <Td className="!align-top">
                    {lead ? (
                      <Person
                        name={lead.name || lead.email || tr.records.crewMember}
                        email={lead.email}
                        tag={tr.records.lead}
                      />
                    ) : (
                      <span className="text-xs text-muted">
                        {t.crewLeadId || tr.records.noLead}
                      </span>
                    )}
                  </Td>
                  <Td className="!align-top">
                    {companionIds.length ? (
                      <div className="space-y-3">
                        {companionIds.map((id) => {
                          const m = crewById.get(id);
                          const a = attendance.get(id);
                          return (
                            <div key={id}>
                              <Person
                                name={a?.name || m?.name || m?.email || id}
                                email={m?.email}
                              />
                              <span
                                className={clsx(
                                  'ml-[42px] mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                  a
                                    ? a.present
                                      ? 'bg-sage text-black'
                                      : 'bg-ink text-bg'
                                    : 'bg-surface2 text-muted',
                                )}
                              >
                                <Icon
                                  name={a ? (a.present ? 'check' : 'close') : 'clock'}
                                  size={12}
                                />
                                {a
                                  ? a.present
                                    ? tr.records.present
                                    : tr.records.absent
                                  : t.status === 'completed'
                                    ? tr.records.notRecorded
                                    : tr.records.pending}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">{tr.records.noCompanions}</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs !align-top">
                    <p className="flex items-center gap-1.5">
                      <Icon name="calendar" size={16} className="text-muted" />
                      {fmtDateTime(tr, t.scheduledAt)}
                    </p>
                    <p className="mt-2 flex items-center gap-1.5 text-muted">
                      <Icon name="clock" size={16} />
                      {tr.records.due(fmtDateTime(tr, t.dueAt))}
                    </p>
                  </Td>
                  <Td className="!align-top">
                    <StatusBadge status={t.status} />
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </Page>
  );
}

function Person({ name, email, tag }: { name: string; email?: string; tag?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar name={name} size={32} />
      <span className="min-w-0">
        <span className="block max-w-[180px] truncate text-sm font-medium">{name}</span>
        {tag && (
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            {tag}
          </span>
        )}
        {email && (
          <span className="block max-w-[180px] truncate text-[11px] text-muted">{email}</span>
        )}
      </span>
    </div>
  );
}
