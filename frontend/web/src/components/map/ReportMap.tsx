import React from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { Report } from '../../store/reportStore';
import { StatusBadge } from '../common/StatusBadge';
import { typeLabel, useT } from '../../i18n';

// Three colours only, so each status differs by fill and ring as well as colour.
export const PIN: Record<string, { fill: string; ring: string }> = {
  pending: { fill: '#000000', ring: '#FFFFFF' },
  assigned: { fill: '#A7B9A0', ring: '#1E3527' },
  in_progress: { fill: '#1E3527', ring: '#A7B9A0' },
  resolved: { fill: '#FFFFFF', ring: '#1E3527' },
};

function pinIcon(status: string) {
  const p = PIN[status] ?? PIN.pending;
  return L.divIcon({
    html: `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${p.fill};border:3px solid ${p.ring};box-shadow:0 1px 4px rgba(0,0,0,.45)"></span>`,
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -12],
  });
}

/** The street map itself, the same on every map of the portal. */
export const BaseMap = () => (
  <TileLayer
    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  />
);

interface Props {
  reports: Report[];
  onViewReport?: (report: Report) => void;
}

export function ReportMap({ reports, onViewReport }: Props) {
  const tr = useT();
  const placed = reports.filter(
    (r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lng)) && r.lat && r.lng,
  );

  return (
    <MapContainer
      center={[4.155, 9.241]}
      zoom={13}
      style={{ height: '100%', width: '100%' }}
      scrollWheelZoom={false}
    >
      <BaseMap />
      {placed.map((report) => (
        <Marker
          key={report.reportId}
          position={[Number(report.lat), Number(report.lng)]}
          icon={pinIcon(report.status)}
        >
          <Popup>
            <div className="min-w-[200px] space-y-2 font-sans">
              <p className="text-base font-bold leading-tight text-black">
                {typeLabel(tr, report.type)}
              </p>
              <p className="text-xs text-neutral-600">{report.address}</p>
              <StatusBadge status={report.status} />
              {onViewReport && (
                <button
                  type="button"
                  onClick={() => onViewReport(report)}
                  className="block rounded-full bg-[#1E3527] px-4 py-2 text-xs font-semibold text-white"
                >
                  {tr.map.open}
                </button>
              )}
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

export function MapLegend() {
  const tr = useT();
  const items = ['pending', 'assigned', 'in_progress', 'resolved'] as const;
  return (
    <div
      className="absolute bottom-3 left-3 right-3 z-[402] flex flex-wrap gap-x-4 gap-y-2 rounded-field bg-white/95 px-4 py-2.5 text-black shadow-float sm:right-auto"
      aria-label={tr.map.legend}
    >
      {items.map((s) => (
        <span key={s} className="flex items-center gap-2 text-xs font-semibold">
          <span
            className="h-3.5 w-3.5 rounded-full"
            style={{ background: PIN[s].fill, border: `2.5px solid ${PIN[s].ring}` }}
          />
          {tr.status[s]}
        </span>
      ))}
    </div>
  );
}
