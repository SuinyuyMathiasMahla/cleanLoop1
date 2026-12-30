import React, { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Report, useReportStore } from '../../store/reportStore';
import { ago, typeLabel, useT } from '../../i18n';
import { Banner } from '../../ui/blocks';
import { Icon } from '../../ui/core';
import { Button } from '../common/Button';
import { Confirm } from '../common/Modal';
import { LoadError } from '../common/EmptyState';
import { ReportTypeIcon } from '../common/ReportTypeIcon';
import { photosOf, sameFirstPhoto } from './ReportPhotos';

/** How many people reported the place; nothing for a report on its own. */
export function SiteCount({ report, size = 'sm' }: { report: Report; size?: 'sm' | 'md' }) {
  const tr = useT();
  const count = report.siteReports ?? 1;
  if (count < 2) return null;
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-surface2 font-semibold',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-sm',
      )}
    >
      <Icon name="group" size={size === 'sm' ? 14 : 16} />
      {tr.reports.sub(count)}
    </span>
  );
}

function OtherReport({
  report,
  photos,
  title,
  text,
  meta,
  action,
}: {
  report: Report;
  photos: string[];
  title: string;
  text: string;
  meta: string;
  action: React.ReactNode;
}) {
  const tr = useT();
  const [photo, ...more] = photos;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-card bg-surface p-3">
      {photo ? (
        <img
          src={photo}
          alt={tr.reports.photoAlt(report.address)}
          loading="lazy"
          className="h-16 w-16 shrink-0 rounded-[12px] object-cover"
        />
      ) : (
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[12px] bg-surface2">
          <ReportTypeIcon type={report.type} />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-40">
        <p className="break-words font-semibold">{title}</p>
        <p className="break-words text-sm">{text}</p>
        <p className="text-xs text-muted">{meta}</p>
        {more.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {more.map((url) => (
              <img
                key={url}
                src={url}
                alt={tr.reports.photoAlt(report.address)}
                loading="lazy"
                className="h-12 w-12 rounded-[12px] object-cover"
              />
            ))}
          </div>
        )}
      </div>
      {action}
    </li>
  );
}

/**
 * The other reports of the same place, each of which an admin can take out of the group, and
 * the open reports close by that may be the same place too.
 */
export function SiteReports({
  site,
  onChanged,
}: {
  site: Report;
  onChanged: (report: Report) => void;
}) {
  const tr = useT();
  const { readReport, separateReport, mergeReports } = useReportStore();
  const [detail, setDetail] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [toMerge, setToMerge] = useState<Report | null>(null);
  const others = (site.siteReports ?? 1) - 1;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setDetail(await readReport(site.reportId));
    } catch {
      setFailed(true);
    }
  }, [readReport, site.reportId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs one change, then shows the report that is left. */
  const change = async (id: string, act: () => Promise<string>, message: string) => {
    setBusy(id);
    setError('');
    try {
      const report = await readReport(await act());
      setDetail(report);
      onChanged(report);
    } catch {
      setError(message);
    } finally {
      setBusy(null);
      setToMerge(null);
    }
  };
  const separate = (repeat: Report) =>
    change(
      repeat.reportId,
      async () => {
        await separateReport(repeat.reportId);
        return site.reportId;
      },
      tr.reports.errSeparate,
    );
  const merge = (other: Report) =>
    change(other.reportId, () => mergeReports(site.reportId, other.reportId), tr.reports.errMerge);

  const repeats = detail?.repeats ?? [];
  const nearby = detail?.nearby ?? [];
  return (
    <>
      {error && <Banner tone="error">{error}</Banner>}
      {others > 0 && (
        <section aria-labelledby="site-reports">
          <h3 id="site-reports" className="eyebrow mb-1">
            {tr.reports.siteTitle}
          </h3>
          <p className="mb-3 text-sm text-muted">{tr.reports.siteBody}</p>
          {failed ? (
            <LoadError onRetry={() => void load()} />
          ) : (
            <ul className="space-y-2" aria-busy={!detail}>
              {detail
                ? repeats.map((r) => (
                    <OtherReport
                      key={r.reportId}
                      report={r}
                      photos={sameFirstPhoto(r, site) ? [] : photosOf(r)}
                      title={r.submitterName || tr.common.community}
                      text={r.description || tr.reports.meToo}
                      meta={[ago(tr, r.createdAt), r.trackingCode].filter(Boolean).join(' · ')}
                      action={
                        <Button
                          variant="tonal"
                          size="sm"
                          className="w-full sm:w-auto"
                          disabled={!!busy}
                          isLoading={busy === r.reportId}
                          onClick={() => void separate(r)}
                        >
                          {tr.reports.separate}
                        </Button>
                      }
                    />
                  ))
                : Array.from({ length: others }, (_, i) => (
                    <li key={i} className="h-[88px] animate-pulse rounded-card bg-surface" />
                  ))}
            </ul>
          )}
        </section>
      )}

      {/* Only when there is one: most reports have no other close by. */}
      {nearby.length > 0 && (
        <section aria-labelledby="near-reports">
          <h3 id="near-reports" className="eyebrow mb-1">
            {tr.reports.nearTitle}
          </h3>
          <p className="mb-3 text-sm text-muted">{tr.reports.nearBody}</p>
          <ul className="space-y-2">
            {nearby.map((r) => (
              <OtherReport
                key={r.reportId}
                report={r}
                photos={photosOf(r)}
                title={r.address || typeLabel(tr, r.type)}
                text={`${typeLabel(tr, r.type)} · ${tr.status[r.status]}`}
                meta={`${tr.reports.metresAway(r.metres)} · ${ago(tr, r.createdAt)}`}
                action={
                  <Button
                    variant="tonal"
                    size="sm"
                    className="w-full sm:w-auto"
                    disabled={!!busy}
                    onClick={() => setToMerge(r)}
                  >
                    {tr.reports.merge}
                  </Button>
                }
              />
            ))}
          </ul>
        </section>
      )}

      <Confirm
        isOpen={!!toMerge}
        title={tr.reports.mergeTitle}
        body={tr.reports.mergeBody}
        action={tr.reports.mergeAction}
        busy={!!busy}
        onConfirm={() => toMerge && void merge(toMerge)}
        onClose={() => setToMerge(null)}
      />
    </>
  );
}
