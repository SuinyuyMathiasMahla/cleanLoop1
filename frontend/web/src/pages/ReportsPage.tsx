import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { useReportStore, Report, ReportStatus, ReportType } from '../store/reportStore';
import { StatusBadge } from '../components/common/StatusBadge';
import { Button, IconButton } from '../components/common/Button';
import { Input, Select } from '../components/common/Input';
import { Confirm, Modal } from '../components/common/Modal';
import { ReasonModal } from '../components/common/ReasonModal';
import { EmptyState, LoadError } from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/LoadingSpinner';
import { ReportPhotos } from '../components/reports/ReportPhotos';
import { AreaTag, isAreaOnly, PlaceReport } from '../components/reports/PlaceReport';
import { SiteCount, SiteReports } from '../components/reports/SiteReports';
import { PriorityTag } from '../components/common/PriorityTag';
import { ReportTypeIcon } from '../components/common/ReportTypeIcon';
import { useDebounce } from '../hooks/useDebounce';
import { Banner, Chip, Page, PageHead, Table, Td } from '../ui/blocks';
import { Icon, IconName, shortId } from '../ui/core';
import { ago, fmtDate, fmtDateTime, typeLabel, useT } from '../i18n';
import type { ExportDoc } from '../export';
import { ExportMenu } from '../export/ExportMenu';

const STATUSES: ReportStatus[] = ['pending', 'assigned', 'in_progress', 'resolved'];
const TYPES: ReportType[] = ['overflow', 'dumping'];

/** The crew a report went to (falls back to the id, then the legacy field). */
const crewOf = (r: Report): string | null =>
  r.assignedCrewName || r.assignedCrewId || r.assignedTo || null;

export function ReportsPage() {
  const tr = useT();
  const {
    list: reports,
    cursors,
    listLoading: isLoading,
    listError: loadError,
    filters,
    fetchList,
    fetchMatching,
    reopenReport,
    deleteReport,
    setFilters,
    setSelectedReport,
    selectedReport,
  } = useReportStore();

  const [search, setSearch] = useState(filters.search ?? '');
  const [view, setView] = useState<Report | null>(null);
  const [toPlace, setToPlace] = useState<Report | null>(null);
  const [toReopen, setToReopen] = useState<Report | null>(null);
  const [toDelete, setToDelete] = useState<Report | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebounce(search, 400);

  useEffect(() => {
    setFilters({ search: debounced || undefined });
    // setFilters is stable; only the typed text matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  useEffect(() => {
    void fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  // A report picked on the Board or the map opens here.
  useEffect(() => {
    if (selectedReport) {
      setView(selectedReport);
      setSelectedReport(null);
    }
  }, [selectedReport, setSelectedReport]);

  // The API pages by position and gives no total, so count what has been paged through.
  const hasNext = cursors.length > filters.page;
  const counted = (filters.page - 1) * filters.limit + reports.length;
  const filtered = !!(
    filters.status ||
    filters.type ||
    filters.search ||
    filters.dateFrom ||
    filters.dateTo
  );

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteReport(toDelete.reportId);
      if (view?.reportId === toDelete.reportId) setView(null);
      setToDelete(null);
    } catch {
      setError(tr.reports.errDelete);
    } finally {
      setDeleting(false);
    }
  };

  /** Every report behind the filters, with the filters named so the file explains itself. */
  const build = async (): Promise<ExportDoc> => {
    const all = await fetchMatching();
    const day = (d: string) => fmtDate(tr, `${d}T00:00:00`);
    const scope = [
      filters.type && typeLabel(tr, filters.type),
      filters.status && tr.status[filters.status as ReportStatus],
      filters.search && `“${filters.search}”`,
      filters.dateFrom && tr.export.from(day(filters.dateFrom)),
      filters.dateTo && tr.export.to(day(filters.dateTo)),
    ].filter(Boolean);
    return {
      file: `cleanloop-reports-${format(new Date(), 'yyyy-MM-dd')}`,
      title: tr.reports.title,
      scope: scope.join(', ') || tr.export.everything,
      facts: [
        { label: tr.reports.title, value: String(all.length) },
        ...STATUSES.map((s) => ({
          label: tr.status[s],
          value: String(all.filter((r) => r.status === s).length),
        })),
      ],
      columns: [
        { label: tr.reports.colReport, width: 23 },
        { label: tr.reports.colCode, width: 12, under: true },
        { label: tr.reports.colPlace, width: 37 },
        { label: tr.reports.ward, width: 18 },
        { label: tr.reports.colStatus, width: 25, kind: 'status' },
        { label: tr.reports.colSent, width: 19, kind: 'date' },
        { label: tr.reports.crew, width: 21 },
        { label: tr.priority.label, width: 15 },
        { label: tr.reports.colCount, width: 18, kind: 'number' },
      ],
      rows: all.map((r) => [
        typeLabel(tr, r.type),
        `#${shortId(r.reportId)}`,
        r.address,
        r.ward,
        { status: r.status, label: tr.status[r.status] ?? r.status },
        new Date(r.createdAt),
        crewOf(r),
        r.priority && tr.priority[r.priority],
        r.siteReports ?? 1,
      ]),
    };
  };

  const clear = () => {
    setSearch('');
    setFilters({
      status: undefined,
      type: undefined,
      search: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    });
  };

  return (
    <Page
      head={
        <PageHead
          title={tr.reports.title}
          sub={hasNext ? tr.reports.subMore(counted) : tr.reports.sub(counted)}
          actions={<ExportMenu build={build} onError={setError} disabled={reports.length === 0} />}
        />
      }
    >
      {/* Filters only once there is something to filter. */}
      {(isLoading || reports.length > 0 || filtered) && (
        <>
          <div
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
            role="group"
            aria-label={tr.reports.byStatus}
          >
            <Chip
              label={tr.common.all}
              on={!filters.status}
              onClick={() => setFilters({ status: undefined })}
            />
            {STATUSES.map((s) => (
              <Chip
                key={s}
                label={tr.status[s]}
                on={filters.status === s}
                onClick={() => setFilters({ status: s })}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-start">
            <Input
              label={tr.reports.search}
              icon="search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="col-span-2 lg:col-span-1"
            />
            <Select
              label={tr.reports.type}
              value={filters.type || ''}
              onChange={(e) => setFilters({ type: e.target.value || undefined })}
              placeholder={tr.reports.allTypes}
              options={TYPES.map((t) => ({ value: t, label: typeLabel(tr, t) }))}
              className="col-span-2 lg:col-span-1"
            />
            <Input
              label={tr.reports.from}
              type="date"
              value={filters.dateFrom || ''}
              onChange={(e) => setFilters({ dateFrom: e.target.value || undefined })}
            />
            <Input
              label={tr.reports.to}
              type="date"
              value={filters.dateTo || ''}
              onChange={(e) => setFilters({ dateTo: e.target.value || undefined })}
            />
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                icon="close"
                onClick={clear}
                className="col-span-2 h-14 lg:col-span-1"
              >
                {tr.common.clear}
              </Button>
            )}
          </div>
        </>
      )}

      {error && <Banner tone="error">{error}</Banner>}

      <section aria-label={tr.reports.title} className="space-y-4">
        {isLoading ? (
          <TableSkeleton rows={8} cols={5} />
        ) : loadError && reports.length === 0 ? (
          <LoadError onRetry={() => void fetchList()} />
        ) : reports.length === 0 ? (
          filtered ? (
            <EmptyState
              icon="filter"
              title={tr.reports.noMatch}
              description={tr.reports.noMatchBody}
              action={
                <Button variant="tonal" onClick={clear}>
                  {tr.common.clear}
                </Button>
              }
            />
          ) : (
            <EmptyState icon="camera" title={tr.reports.fresh} description={tr.reports.freshBody} />
          )
        ) : (
          <>
            {/* Phones: one card per report. */}
            <ul className="space-y-2 md:hidden">
              {reports.map((r) => (
                <li
                  key={r.reportId}
                  className="flex items-center gap-3 rounded-card bg-surface p-3"
                >
                  <button
                    type="button"
                    onClick={() => setView(r)}
                    className="press flex min-w-0 flex-1 items-center gap-3 rounded-field text-left"
                  >
                    <Thumb r={r} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {r.address || typeLabel(tr, r.type)}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {typeLabel(tr, r.type)} · {ago(tr, r.createdAt)}
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        <StatusBadge status={r.status} />
                        <PriorityTag priority={r.status === 'resolved' ? undefined : r.priority} />
                        <SiteCount report={r} />
                        <AreaTag report={r} />
                      </span>
                    </span>
                  </button>
                  <IconButton
                    icon="trash"
                    label={tr.reports.delete}
                    size="sm"
                    onClick={() => setToDelete(r)}
                    disabled={deleting && toDelete?.reportId === r.reportId}
                  />
                </li>
              ))}
            </ul>

            <div className="hidden md:block">
              <Table
                head={[
                  tr.reports.colReport,
                  tr.reports.colPlace,
                  tr.reports.colStatus,
                  tr.reports.colSent,
                  tr.common.actions,
                ]}
              >
                {reports.map((r) => (
                  <tr key={r.reportId}>
                    <Td>
                      <button
                        type="button"
                        onClick={() => setView(r)}
                        className="press flex items-center gap-3 rounded-field text-left"
                      >
                        <Thumb r={r} />
                        <span>
                          <span className="block whitespace-nowrap font-semibold">
                            {typeLabel(tr, r.type)}
                          </span>
                          <span className="block text-xs tabular-nums text-muted">
                            #{shortId(r.reportId)}
                          </span>
                        </span>
                      </button>
                    </Td>
                    <Td className="lg:max-w-[300px]">
                      <span className="flex items-center gap-1.5">
                        <Icon name="pin" size={16} className="text-muted" />
                        <span className="truncate">{r.address}</span>
                      </span>
                    </Td>
                    <Td>
                      <span className="flex flex-wrap gap-1.5">
                        <StatusBadge status={r.status} />
                        <PriorityTag priority={r.status === 'resolved' ? undefined : r.priority} />
                        <SiteCount report={r} />
                        <AreaTag report={r} />
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{ago(tr, r.createdAt)}</Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <IconButton
                          icon="eye"
                          label={tr.reports.open}
                          size="sm"
                          onClick={() => setView(r)}
                        />
                        {r.status === 'resolved' && (
                          <IconButton
                            icon="refresh"
                            label={tr.reports.reopen}
                            size="sm"
                            onClick={() => setToReopen(r)}
                          />
                        )}
                        <IconButton
                          icon="trash"
                          label={tr.reports.delete}
                          size="sm"
                          onClick={() => setToDelete(r)}
                        />
                      </div>
                    </Td>
                  </tr>
                ))}
              </Table>
            </div>
          </>
        )}

        {(filters.page > 1 || hasNext) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-muted">{tr.common.page(filters.page)}</span>
            <div className="flex gap-2">
              <Button
                variant="tonal"
                size="sm"
                icon="chevronLeft"
                disabled={filters.page <= 1}
                onClick={() => setFilters({ page: filters.page - 1 })}
              >
                {tr.common.prev}
              </Button>
              <Button
                variant="tonal"
                size="sm"
                iconRight="chevronRight"
                disabled={!hasNext}
                onClick={() => setFilters({ page: filters.page + 1 })}
              >
                {tr.common.next}
              </Button>
            </div>
          </div>
        )}
      </section>

      {view && (
        <Modal
          isOpen
          onClose={() => setView(null)}
          title={tr.reports.detailTitle(shortId(view.reportId, 8))}
          size="lg"
          footer={
            <>
              <Button variant="ghost" icon="trash" onClick={() => setToDelete(view)}>
                {tr.reports.delete}
              </Button>
              {view.status === 'resolved' && (
                <Button
                  variant="tonal"
                  icon="refresh"
                  onClick={() => {
                    setToReopen(view);
                    setView(null);
                  }}
                >
                  {tr.reports.reopen}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={view.status} size="md" />
              <SiteCount report={view} size="md" />
              <span className="flex items-center gap-1.5 text-base font-semibold">
                <ReportTypeIcon type={view.type} />
                {typeLabel(tr, view.type)}
              </span>
            </div>

            {isAreaOnly(view) && view.status !== 'resolved' && (
              <Banner
                icon="pin"
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setToPlace(view);
                      setView(null);
                    }}
                  >
                    {tr.placing.open}
                  </Button>
                }
              >
                {tr.placing.notice}
              </Banner>
            )}

            <ReportPhotos key={`photos-${view.reportId}`} report={view} />

            <dl className="grid gap-4 sm:grid-cols-2">
              <Info icon="pin" label={tr.reports.place} value={view.address} />
              <Info
                icon="user"
                label={tr.reports.by}
                value={view.submitterName || tr.common.community}
              />
              <Info
                icon="calendar"
                label={tr.reports.sent}
                value={fmtDateTime(tr, view.createdAt)}
              />
              {crewOf(view) && <Info icon="crew" label={tr.reports.crew} value={crewOf(view)!} />}
              {view.priority && (
                <Info
                  icon="flag"
                  label={tr.priority.label}
                  value={
                    view.priorityRaised
                      ? tr.priority.raised(tr.priority[view.priority], view.siteReports ?? 1)
                      : tr.priority[view.priority]
                  }
                />
              )}
              {view.ward && !/^\s*-?\d+(\.\d+)?\s*,/.test(view.ward) && (
                <Info icon="city" label={tr.reports.ward} value={view.ward} />
              )}
            </dl>

            {view.description && (
              <div>
                <p className="eyebrow mb-2">{tr.reports.said}</p>
                <p className="rounded-field bg-surface p-4 text-base leading-relaxed">
                  {view.description}
                </p>
              </div>
            )}

            {(view.status !== 'resolved' || (view.siteReports ?? 1) > 1) && (
              <SiteReports key={view.reportId} site={view} onChanged={setView} />
            )}
          </div>
        </Modal>
      )}

      {toPlace && (
        <PlaceReport
          report={toPlace}
          onClose={() => {
            setView(toPlace);
            setToPlace(null);
          }}
          onPlaced={(placed) => {
            setToPlace(null);
            setView(placed);
          }}
        />
      )}

      {toReopen && (
        <ReasonModal
          title={tr.reports.reopenTitle}
          body={tr.reports.reopenBody(toReopen.address || typeLabel(tr, toReopen.type))}
          hint={tr.reports.reopenHint}
          errors={{ missing: tr.reports.errReopenReason, failed: tr.reports.errReopen }}
          keep={tr.reports.keepCleaned}
          action={tr.reports.reopen}
          onConfirm={(reason) => reopenReport(toReopen.reportId, reason)}
          onClose={() => setToReopen(null)}
        />
      )}

      <Confirm
        isOpen={!!toDelete}
        title={tr.reports.confirmTitle}
        body={
          (toDelete?.siteReports ?? 1) > 1
            ? tr.reports.confirmBodySite((toDelete?.siteReports ?? 1) - 1)
            : tr.reports.confirmBody
        }
        action={tr.reports.confirmAction}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </Page>
  );
}

function Thumb({ r }: { r: Report }) {
  return r.photoUrl ? (
    <img
      src={r.photoUrl}
      alt=""
      loading="lazy"
      className="h-12 w-12 shrink-0 rounded-[12px] object-cover"
    />
  ) : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-surface2">
      <ReportTypeIcon type={r.type} />
    </span>
  );
}

function Info({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface">
        <Icon name={icon} size={20} />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold text-muted">{label}</dt>
        <dd className="break-words text-base">{value || '—'}</dd>
      </div>
    </div>
  );
}
