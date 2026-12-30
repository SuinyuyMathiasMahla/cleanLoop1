import React, { useState } from 'react';
import clsx from 'clsx';
import type { Report } from '../../store/reportStore';
import { typeLabel, useT } from '../../i18n';

/** Every photo the person sent; an API without `photoUrls` gives the one it has. */
export const photosOf = (r: Report): string[] =>
  r.photoUrls?.length ? r.photoUrls : r.photoUrl ? [r.photoUrl] : [];

/** Signed links to one photo differ in the query each time they are made. */
const fileOf = (url?: string) => url?.split('?')[0];
export const sameFirstPhoto = (a: Report, b: Report) =>
  fileOf(photosOf(a)[0]) === fileOf(photosOf(b)[0]);

/** A report's photo, with the others to pick from below it when there are several. */
export function ReportPhotos({ report }: { report: Report }) {
  const tr = useT();
  const [picked, setPicked] = useState(0);
  const [broken, setBroken] = useState<string[]>([]);
  const photos = photosOf(report).filter((url) => !broken.includes(url));
  if (!photos.length) return null;
  const shown = photos[picked] ?? photos[0];
  const alt = tr.reports.photoAlt(report.address || typeLabel(tr, report.type));
  return (
    <div className="space-y-3">
      <img
        key={shown}
        src={shown}
        alt={alt}
        className="max-h-80 w-full animate-fade rounded-card object-cover"
        onError={() => setBroken((all) => [...all, shown])}
      />
      {photos.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {photos.map((url, i) => (
            <li key={url}>
              <button
                type="button"
                onClick={() => setPicked(i)}
                aria-label={tr.reports.photoN(i + 1, photos.length)}
                aria-pressed={url === shown}
                className={clsx(
                  'block rounded-[16px] border-2 p-0.5 transition-transform active:scale-95',
                  url === shown ? 'border-primary' : 'border-transparent hover:border-line',
                )}
              >
                <img
                  src={url}
                  alt=""
                  className="h-14 w-14 rounded-[12px] object-cover sm:h-16 sm:w-16"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
