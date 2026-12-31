import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { useTaskStore, Task, TaskStatus, CreateTaskInput } from '../store/taskStore';
import { useReportStore } from '../store/reportStore';
import { useCrewStore } from '../store/crewStore';
import { PriorityTag } from '../components/common/PriorityTag';
import { StatusBadge } from '../components/common/StatusBadge';
import { Button, ButtonState, IconButton } from '../components/common/Button';
import { Input, PillSelect, Select, Textarea } from '../components/common/Input';
import { Confirm, Modal } from '../components/common/Modal';
import { ReasonModal } from '../components/common/ReasonModal';
import { EmptyState, LoadError } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSpinner';
import { Avatar, Banner, Chip, Page, PageHead, Table, Td } from '../ui/blocks';
import { Icon, shortId, useShake } from '../ui/core';
import { fmtDateTime, useT, validDate } from '../i18n';

interface TaskForm {
  title: string;
  description: string;
  reportIds: string[];
  crewLeadId: string;
  crewMemberIds: string[];
  scheduledAt: string;
  dueAt: string;
  notes: string;
}

const EMPTY: TaskForm = {
  title: '',
  description: '',
  reportIds: [],
  crewLeadId: '',
  crewMemberIds: [],
  scheduledAt: '',
  dueAt: '',
  notes: '',
};
const MAX_COMPANIONS = 3;

// The steps an admin can take from each status (docs/api/state-machines.md). Completing is
// not here: it needs evidence photos and attendance, which the crew lead sends from the app.
const NEXT: Record<TaskStatus, TaskStatus[]> = {
  scheduled: ['in_progress', 'cancelled'],
  assigned: ['in_progress', 'cancelled'],
  in_progress: ['cancelled'],
  completed: [],
  cancelled: [],
};

const isOverdue = (t: { status: string; dueAt?: string }) => {
  if (t.status === 'completed' || t.status === 'cancelled') return false;
  const due = validDate(t.dueAt);
  return !!due && due.getTime() < Date.now();
};

type Filter = 'all' | 'assigned' | 'in_progress' | 'overdue' | 'completed' | 'cancelled';
const FILTERS: Filter[] = ['all', 'assigned', 'in_progress', 'overdue', 'completed', 'cancelled'];

export function TasksPage() {
  const tr = useT();
  const [params, setParams] = useSearchParams();
  const {
    tasks,
    isLoading,
    error,
    fetchTasks,
    createTask,
    updateTask,
    setTaskStatus,
    deleteTask,
    clearError,
  } = useTaskStore();
  const { reports, fetchReports } = useReportStore();
  const { crew, fetchCrew } = useCrewStore();

  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [form, setForm] = useState<TaskForm>(EMPTY);
  const [tried, setTried] = useState(false);
  const [createState, setCreateState] = useState<ButtonState>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { shakeClass, onAnimationEnd, shake } = useShake();

  const [crewTask, setCrewTask] = useState<Task | null>(null);
  const [companions, setCompanions] = useState<string[]>([]);
  const [crewError, setCrewError] = useState<string | null>(null);
  const [crewState, setCrewState] = useState<ButtonState>('idle');

  const [toDelete, setToDelete] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Cancelling needs a reason (PATCH /tasks/{id}/status requires it), so it opens a dialog.
  const [toCancel, setToCancel] = useState<Task | null>(null);

  useEffect(() => {
    void fetchTasks();
    void fetchReports();
    void fetchCrew();
    // Load once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const waiting = reports.filter((r) => r.status === 'pending');
  const active = crew.filter((c) => c.status === 'active');
  // All crew, not just active, so tasks led by someone inactive still show a name.
  const crewById = useMemo(() => new Map(crew.map((c) => [c.crewId, c])), [crew]);

  const leadOf = (t: Task) =>
    t.crewLeadName ||
    crewById.get(t.crewLeadId)?.name ||
    (t as Task & { crewLeadEmail?: string }).crewLeadEmail ||
    crewById.get(t.crewLeadId)?.email ||
    t.crewLeadId;
  const companionsOf = (t: Task) =>
    (t.crewIds ?? t.crewMemberIds ?? []).filter((id) => id !== t.crewLeadId);

  const errs = {
    title: form.title.trim() ? undefined : tr.tasks.errTitle,
    crewLeadId: form.crewLeadId ? undefined : tr.tasks.errLead,
    crewMemberIds:
      form.crewMemberIds.length < 1
        ? tr.tasks.errCompMin
        : form.crewMemberIds.length > MAX_COMPANIONS
          ? tr.tasks.errCompMax
          : undefined,
    scheduledAt: form.scheduledAt ? undefined : tr.tasks.errStart,
    dueAt: !form.dueAt
      ? tr.tasks.errDue
      : form.scheduledAt && new Date(form.dueAt) <= new Date(form.scheduledAt)
        ? tr.tasks.errDueBefore
        : undefined,
  };
  const invalid = Object.values(errs).some(Boolean);

  const openCreate = () => {
    clearError();
    setCreating(true);
  };

  const closeCreate = () => {
    setCreating(false);
    setForm(EMPTY);
    setTried(false);
    setSubmitError(null);
    setCreateState('idle');
    if (params.get('new')) setParams({}, { replace: true });
  };

  const submit = async () => {
    setTried(true);
    if (invalid) return shake();
    setCreateState('loading');
    setSubmitError(null);
    try {
      const input: CreateTaskInput = {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        reportIds: form.reportIds,
        crewLeadId: form.crewLeadId,
        crewMemberIds: form.crewMemberIds,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        dueAt: new Date(form.dueAt).toISOString(),
        notes: form.notes.trim() || undefined,
      };
      await createTask(input);
      setCreateState('done');
      setTimeout(closeCreate, 700);
    } catch (err) {
      setCreateState('idle');
      setSubmitError(err instanceof Error ? err.message : tr.tasks.errCreate);
      shake();
    }
  };

  const toggle = (list: string[], id: string, max?: number) =>
    list.includes(id)
      ? list.filter((x) => x !== id)
      : max && list.length >= max
        ? list
        : [...list, id];

  const openCrew = (t: Task) => {
    setCrewTask(t);
    setCompanions(companionsOf(t));
    setCrewError(null);
    setCrewState('idle');
  };

  const saveCrew = async () => {
    if (!crewTask) return;
    if (companions.length < 1 || companions.length > MAX_COMPANIONS) {
      setCrewError(tr.tasks.compErr);
      return shake();
    }
    setCrewState('loading');
    setCrewError(null);
    try {
      await updateTask(crewTask.taskId, { crewIds: companions });
      setCrewState('done');
      setTimeout(() => setCrewTask(null), 700);
    } catch (err) {
      setCrewState('idle');
      setCrewError(err instanceof Error ? err.message : tr.tasks.compSaveErr);
    }
  };

  const changeStatus = (t: Task, status: TaskStatus) => {
    if (status === 'cancelled') {
      setToCancel(t);
      return;
    }
    void setTaskStatus(t.taskId, status).catch(() => undefined);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteTask(toDelete.taskId);
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  // Older tasks may still carry the legacy `scheduled` status: they are not started either.
  const groups: Record<Filter, Task[]> = {
    all: tasks,
    assigned: tasks.filter((t) => t.status === 'assigned' || t.status === 'scheduled'),
    in_progress: tasks.filter((t) => t.status === 'in_progress'),
    overdue: tasks.filter(isOverdue),
    completed: tasks.filter((t) => t.status === 'completed'),
    cancelled: tasks.filter((t) => t.status === 'cancelled'),
  };
  const shown = groups[filter];

  const statusOptions = (t: Task) =>
    [t.status, ...NEXT[t.status]].map((s) => ({ value: s, label: tr.status[s] }));

  const others = active.filter((c) => c.crewId !== form.crewLeadId);
  const crewOthers = active.filter((c) => c.crewId !== crewTask?.crewLeadId);

  return (
    <Page
      head={
        <PageHead
          title={tr.tasks.title}
          sub={tr.tasks.sub(tasks.length)}
          actions={
            <Button size="sm" icon="plus" onClick={openCreate}>
              {tr.tasks.create}
            </Button>
          }
        />
      }
    >
      {error && tasks.length > 0 && <Banner tone="error">{tr.common.error}</Banner>}

      {(isLoading || tasks.length > 0) && (
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
          role="group"
          aria-label={tr.tasks.filterLabel}
        >
          {FILTERS.map((f) => (
            <Chip
              key={f}
              label={f === 'all' ? tr.common.all : tr.status[f]}
              count={isLoading ? undefined : groups[f].length}
              on={filter === f}
              onClick={() => setFilter(f)}
            />
          ))}
        </div>
      )}

      <section aria-label={tr.tasks.title}>
        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : error && tasks.length === 0 ? (
          <LoadError onRetry={() => void fetchTasks()} />
        ) : tasks.length === 0 ? (
          <EmptyState
            icon="tasks"
            title={tr.tasks.emptyTitle}
            description={
              waiting.length ? tr.tasks.emptyWaiting(waiting.length) : tr.tasks.emptyBody
            }
            action={
              <Button icon="plus" onClick={openCreate}>
                {tr.tasks.create}
              </Button>
            }
          />
        ) : shown.length === 0 ? (
          <EmptyState
            icon="filter"
            title={tr.tasks.noMatch}
            description={tr.tasks.noMatchBody}
            action={
              <Button variant="tonal" onClick={() => setFilter('all')}>
                {tr.tasks.showAll}
              </Button>
            }
          />
        ) : (
          <Table
            head={[
              tr.tasks.colTask,
              tr.tasks.colLead,
              tr.tasks.colDue,
              tr.tasks.colStatus,
              tr.common.actions,
            ]}
          >
            {shown.map((t) => {
              const late = isOverdue(t);
              const withIds = companionsOf(t);
              return (
                <tr key={t.taskId}>
                  <Td className="lg:max-w-[240px]">
                    <p className="font-semibold">{t.title}</p>
                    {t.description && (
                      <p className="mt-0.5 truncate text-xs text-muted">{t.description}</p>
                    )}
                    <p className="mt-1 text-xs text-muted">
                      {tr.tasks.reportsCount((t.reportIds ?? []).length)}
                    </p>
                  </Td>
                  <Td className="cell-full">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={leadOf(t)} size={32} />
                      <div className="min-w-0">
                        <p className="max-w-[180px] truncate font-medium">{leadOf(t)}</p>
                        {withIds.length > 0 && (
                          <p className="max-w-[200px] truncate text-xs text-muted">
                            {tr.tasks.with(
                              withIds.map((id) => crewById.get(id)?.name ?? id).join(', '),
                            )}
                          </p>
                        )}
                      </div>
                      {t.status !== 'completed' && t.status !== 'cancelled' && (
                        <IconButton
                          icon="userPlus"
                          label={tr.tasks.addCompanions}
                          size="sm"
                          variant="tonal"
                          onClick={() => openCrew(t)}
                        />
                      )}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className={clsx(late ? 'font-semibold' : 'text-muted')}>
                      {fmtDateTime(tr, t.dueAt)}
                    </span>
                    <span className="block text-xs text-muted">
                      {tr.tasks.starts(fmtDateTime(tr, t.scheduledAt))}
                    </span>
                    {late && (
                      <span className="mt-1 block">
                        <StatusBadge status="overdue" />
                      </span>
                    )}
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1.5">
                      <StatusBadge status={t.status} />
                      {t.status !== 'completed' && t.status !== 'cancelled' && (
                        <PriorityTag priority={t.priority} />
                      )}
                    </span>
                    {t.status === 'cancelled' && t.cancelReason && (
                      <p className="mt-1 max-w-[180px] truncate text-xs text-muted">
                        {t.cancelReason}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1">
                      {NEXT[t.status].length > 0 && (
                        <PillSelect
                          label={tr.tasks.move}
                          value={t.status}
                          onChange={(e) => changeStatus(t, e.target.value as TaskStatus)}
                          options={statusOptions(t)}
                        />
                      )}
                      <IconButton
                        icon="trash"
                        label={tr.tasks.delete}
                        size="sm"
                        onClick={() => setToDelete(t)}
                      />
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </section>

      <Modal
        isOpen={creating}
        onClose={closeCreate}
        title={tr.tasks.createTitle}
        size="lg"
        footer={
          <>
            <Button variant="tonal" onClick={closeCreate}>
              {tr.common.cancel}
            </Button>
            <Button state={createState} onClick={() => void submit()}>
              {tr.tasks.create}
            </Button>
          </>
        }
      >
        <div className={clsx('space-y-5', shakeClass)} onAnimationEnd={onAnimationEnd}>
          {submitError && <Banner tone="error">{submitError}</Banner>}
          <Input
            label={tr.tasks.fTitle}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            error={errs.title}
            showError={tried}
            hint={tr.tasks.fTitleHint}
            required
          />
          <Textarea
            label={tr.tasks.fDesc}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={3}
          />

          <PickList
            title={tr.tasks.fReports(form.reportIds.length)}
            empty={tr.tasks.noWaiting}
            items={waiting.map((r) => ({
              id: r.reportId,
              title: r.address || `#${shortId(r.reportId)}`,
              sub: `#${shortId(r.reportId)}`,
            }))}
            chosen={form.reportIds}
            onToggle={(id) => setForm((f) => ({ ...f, reportIds: toggle(f.reportIds, id) }))}
          />

          <Select
            label={tr.tasks.fLead}
            value={form.crewLeadId}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                crewLeadId: e.target.value,
                crewMemberIds: f.crewMemberIds.filter((id) => id !== e.target.value),
              }))
            }
            options={active.map((c) => ({ value: c.crewId, label: c.name }))}
            placeholder={tr.tasks.fLeadPick}
            error={errs.crewLeadId}
            showError={tried}
            required
          />

          <PickList
            title={tr.tasks.fCompanions(form.crewMemberIds.length, MAX_COMPANIONS)}
            empty={tr.tasks.noOthers}
            items={others.map((c) => ({ id: c.crewId, title: c.name, sub: c.email }))}
            chosen={form.crewMemberIds}
            max={MAX_COMPANIONS}
            onToggle={(id) =>
              setForm((f) => ({ ...f, crewMemberIds: toggle(f.crewMemberIds, id, MAX_COMPANIONS) }))
            }
            error={tried ? errs.crewMemberIds : undefined}
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              label={tr.tasks.fStart}
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
              error={errs.scheduledAt}
              showError={tried}
              required
            />
            <Input
              label={tr.tasks.fDue}
              type="datetime-local"
              value={form.dueAt}
              onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))}
              error={errs.dueAt}
              showError={tried}
              required
            />
          </div>
          <Textarea
            label={tr.tasks.fNotes}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            rows={2}
          />
        </div>
      </Modal>

      <Modal
        isOpen={!!crewTask}
        onClose={() => setCrewTask(null)}
        title={tr.tasks.compTitle}
        size="md"
        footer={
          <>
            <Button variant="tonal" onClick={() => setCrewTask(null)}>
              {tr.common.cancel}
            </Button>
            <Button state={crewState} onClick={() => void saveCrew()}>
              {tr.tasks.saveCrew}
            </Button>
          </>
        }
      >
        <div className={clsx('space-y-4', shakeClass)} onAnimationEnd={onAnimationEnd}>
          <div className="flex items-center gap-3 rounded-card bg-hero p-4 text-hero-on">
            <Avatar name={crewTask ? leadOf(crewTask) : ''} />
            <div>
              <p className="font-bold">{tr.tasks.compLead(crewTask ? leadOf(crewTask) : '')}</p>
              <p className="text-sm text-white/80">{tr.tasks.compHelp}</p>
            </div>
          </div>
          {crewError && <Banner tone="error">{crewError}</Banner>}
          <PickList
            title={tr.tasks.compCount(companions.length, MAX_COMPANIONS)}
            empty={tr.tasks.noOthers}
            items={crewOthers.map((c) => ({ id: c.crewId, title: c.name, sub: c.email }))}
            chosen={companions}
            max={MAX_COMPANIONS}
            onToggle={(id) => {
              setCompanions((c) => toggle(c, id, MAX_COMPANIONS));
              setCrewError(null);
            }}
            tall
          />
        </div>
      </Modal>

      {toCancel && (
        <ReasonModal
          title={tr.tasks.cancelTitle}
          body={tr.tasks.cancelBody(toCancel.title)}
          hint={tr.tasks.reasonHint}
          errors={{ missing: tr.tasks.errReason, failed: tr.tasks.errCancel }}
          keep={tr.tasks.keepTask}
          action={tr.tasks.cancelTask}
          danger
          onConfirm={(reason) => setTaskStatus(toCancel.taskId, 'cancelled', reason)}
          onClose={() => setToCancel(null)}
        />
      )}

      <Confirm
        isOpen={!!toDelete}
        title={tr.tasks.delTitle}
        body={tr.tasks.delBody(toDelete?.title ?? '')}
        action={tr.tasks.delete}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </Page>
  );
}

/** A list of choices shown as tappable rows with a tick, instead of bare checkboxes. */
function PickList({
  title,
  empty,
  items,
  chosen,
  onToggle,
  max,
  error,
  tall,
}: {
  title: string;
  empty: string;
  items: { id: string; title: string; sub?: string }[];
  chosen: string[];
  onToggle: (id: string) => void;
  max?: number;
  error?: string;
  tall?: boolean;
}) {
  return (
    <fieldset>
      <legend className="mb-2 px-1 text-sm font-semibold">{title}</legend>
      <div
        className={clsx(
          'space-y-1 overflow-y-auto rounded-field border-[1.5px] p-1.5',
          error ? 'border-ink' : 'border-line',
          tall ? 'max-h-72' : 'max-h-48',
        )}
      >
        {items.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted">{empty}</p>
        ) : (
          items.map((it) => {
            const on = chosen.includes(it.id);
            const full = !on && !!max && chosen.length >= max;
            return (
              <label
                key={it.id}
                className={clsx(
                  'press flex cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5',
                  on ? 'bg-tonal' : 'hover:bg-surface',
                  full && 'cursor-not-allowed opacity-40',
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  disabled={full}
                  onChange={() => onToggle(it.id)}
                />
                <span
                  className={clsx(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                    on ? 'border-primary bg-primary text-primary-on' : 'border-line',
                  )}
                >
                  {on && <Icon name="check" size={16} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{it.title}</span>
                  {it.sub && <span className="block truncate text-xs text-muted">{it.sub}</span>}
                </span>
              </label>
            );
          })
        )}
      </div>
      {error && (
        <p className="mt-1.5 flex items-center gap-1.5 px-4 text-xs font-semibold">
          <Icon name="danger" size={14} />
          {error}
        </p>
      )}
    </fieldset>
  );
}
