import { useT } from '../../i18n';

// Shown only in preview mode (frontend/preview-server), so sample data is never
// mistaken for real reports.
export function PreviewBanner() {
  const tr = useT();
  if (import.meta.env.VITE_PREVIEW !== 'true') return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-3 left-1/2 z-[9999] -translate-x-1/2 rounded-full bg-ink px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-bg"
    >
      {tr.common.preview}
    </div>
  );
}
