import React, { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { reportsApi } from '../../services/api';
import { Report, useReportStore } from '../../store/reportStore';
import { ago, useT } from '../../i18n';
import { Banner } from '../../ui/blocks';
import { Icon } from '../../ui/core';
import { Button } from '../common/Button';
import { LoadError } from '../common/EmptyState';
import { ReportTypeIcon } from '../common/ReportTypeIcon';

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

/** The other reports of the same place, each of which an admin can take out of the group. */
export function SiteReports({
  site,
  onSeparated,
}: {
  site: Report;
  onSeparated: (siteReports: number) => void;
}) {
  const tr = useT();
  const separateReport = useReportStore((s) => s.separateReport);
  const [repeats, setRepeats] = useState<Report[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data } = await reportsApi.get(site.reportId);
      setRepeats(data.report.repeats ?? []);
    } catch {
      setFailed(true);
    }
  }, [site.reportId]);

  useEffect(() => {
    void load();
  }, [load]);

  const separate = async (repeat: Report) => {
    setBusy(repeat.reportId);
    setError(false);
    try {
      await separateReport(repeat.reportId, site.reportId);
      const left = (repeats ?? []).filter((r) => r.reportId !== repeat.reportId);
      setRepeats(left);
      onSeparated(left.length + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="site-reports">
      <h3 id="site-reports" className="eyebrow mb-1">
        {tr.reports.siteTitle}
      </h3>
      <p className="mb-3 text-sm text-muted">{tr.reports.siteBody}</p>
      {error && <Banner tone="error">{tr.reports.errSeparate}</Banner>}
      {failed ? (
        <LoadError onRetry={() => void load()} />
      ) : (
        <ul className="space-y-2" aria-busy={!repeats}>
          {repeats
            ? repeats.map((r) => (
                <li
                  key={r.reportId}
                  className="flex flex-wrap items-center gap-3 rounded-card bg-surface p-3"
                >
                  {r.photoUrl && r.photoUrl !== site.photoUrl ? (
                    <img
                      src={r.photoUrl}
                      alt={tr.reports.photoAlt(r.address)}
                      loading="lazy"
                      className="h-16 w-16 shrink-0 rounded-[12px] object-cover"
                    />
                  ) : (
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[12px] bg-surface2">
                      <ReportTypeIcon type={r.type} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="break-words font-semibold">
                      {r.submitterName || tr.common.community}
                    </p>
                    <p className="break-words text-sm">{r.description || tr.reports.meToo}</p>
                    <p className="text-xs text-muted">
                      {[ago(tr, r.createdAt), r.trackingCode].filter(Boolean).join(' · ')}
                    </p>
                  </div>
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
                </li>
              ))
            : Array.from({ length: (site.siteReports ?? 2) - 1 }, (_, i) => (
                <li key={i} className="h-[88px] animate-pulse rounded-card bg-surface" />
              ))}
        </ul>
      )}
    </section>
  );
}
