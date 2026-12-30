import React, { useState } from 'react';
import clsx from 'clsx';
import L, { type LatLng } from 'leaflet';
import { MapContainer, Marker, useMapEvents } from 'react-leaflet';
import { Report, useReportStore } from '../../store/reportStore';
import { useT } from '../../i18n';
import { Banner } from '../../ui/blocks';
import { Icon } from '../../ui/core';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { BaseMap, PIN } from '../map/ReportMap';
import { ReportPhotos } from './ReportPhotos';

export const isAreaOnly = (report: Report) => report.locationPrecision === 'area';

/** Marks a report that waits for an admin to find its spot. */
export function AreaTag({ report, size = 'sm' }: { report: Report; size?: 'sm' | 'md' }) {
  const tr = useT();
  if (!isAreaOnly(report) || report.status === 'resolved') return null;
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line font-semibold',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-sm',
      )}
    >
      <Icon name="pin" size={size === 'sm' ? 14 : 16} />
      {tr.placing.tag}
    </span>
  );
}

// The same pin as in the app, whose foot is the spot
const PLACE_PIN = L.divIcon({
  html:
    `<span style="display:block;width:40px;height:40px;border-radius:50%;background:${PIN.in_progress.fill};border:3px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,.45)"></span>` +
    `<span style="display:block;width:4px;height:14px;margin:0 auto;border-radius:2px;background:${PIN.in_progress.fill}"></span>`,
  className: '',
  iconSize: [40, 54],
  iconAnchor: [20, 54],
});

function Pin({ spot, onMove }: { spot: LatLng | [number, number]; onMove: (to: LatLng) => void }) {
  useMapEvents({ click: (e) => onMove(e.latlng) });
  return (
    <Marker
      draggable
      position={spot}
      icon={PLACE_PIN}
      eventHandlers={{ dragend: (e) => onMove(e.target.getLatLng()) }}
    />
  );
}

/**
 * For a report that names only its area: an admin finds the spot from the photo and the
 * landmark, and a crew is then sent like for any other report.
 */
export function PlaceReport({
  report,
  onClose,
  onPlaced,
}: {
  report: Report;
  onClose: () => void;
  onPlaced: (report: Report) => void;
}) {
  const tr = useT();
  const { placeReport, readReport } = useReportStore();
  const [spot, setSpot] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const middle: [number, number] = [Number(report.lat), Number(report.lng)];

  const save = async () => {
    if (!spot) return setError(tr.placing.errMove);
    setBusy(true);
    setError('');
    try {
      await placeReport(report.reportId, spot.lat, spot.lng);
    } catch {
      setError(tr.placing.errSave);
      setBusy(false);
      return;
    }
    // Saved: when it cannot be read again now, the page shows it at the next refresh
    onPlaced(
      await readReport(report.reportId).catch((): Report => ({
        ...report,
        lat: spot.lat,
        lng: spot.lng,
        locationPrecision: 'exact',
      })),
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={tr.placing.title}
      size="lg"
      footer={
        <>
          <Button variant="tonal" onClick={onClose}>
            {tr.common.cancel}
          </Button>
          <Button isLoading={busy} onClick={() => void save()}>
            {tr.placing.save}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <div>
          <p className="break-words font-semibold">{report.address}</p>
          <p className="text-sm text-muted">{tr.placing.body}</p>
        </div>
        <div className="h-[44vh] min-h-[240px]">
          <MapContainer center={middle} zoom={16} style={{ height: '100%', width: '100%' }}>
            <BaseMap />
            <Pin
              spot={spot ?? middle}
              onMove={(to) => {
                setSpot(to);
                setError('');
              }}
            />
          </MapContainer>
        </div>
        <ReportPhotos report={report} />
      </div>
    </Modal>
  );
}
