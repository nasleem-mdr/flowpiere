import React, { useEffect, useState } from 'react';
import { fetchAll } from '../api/permitApi';

const time = (v) => (v ? new Date(v).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const label = (v) => v?.identifier ?? v ?? '-';

// Snapshot cuaca yang tersimpan pada PTW (bukti, hanya baca)
export default function WeatherHistory({ permitId, stamp }) {
  const [rows, setRows] = useState([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setRows([]);
    setFailed(false);
    if (!permitId) return undefined;
    let active = true;
    fetchAll('hse_weathersnapshot', `$filter=HSE_Permit_ID eq ${permitId}&$orderby=Created`)
      .then((r) => active && setRows(r))
      .catch(() => active && setFailed(true));
    return () => { active = false; };
  }, [permitId, stamp]);

  if (!permitId || (!rows.length && !failed)) return null;
  return (
    <details className="text-sm" style={{ margin: '8px 24px 0', flexShrink: 0 }}>
      <summary>{failed ? 'Riwayat cuaca gagal dimuat' : `Riwayat cuaca (${rows.length})`}</summary>
      <div style={{ maxHeight: 180, overflow: 'auto' }}>
        {rows.map((r) => (
          <p key={r.id} style={{ padding: '6px 0', borderBottom: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>
            <strong>{time(r.Created)} · {label(r.SnapshotStatus)}</strong> · {r.LocationName || '-'} · {label(r.WeatherStatus)}
            {r.WeatherDesc && ` · ${r.WeatherDesc}, ${r.Temperature} °C, angin ${r.WindSpeed} km/jam`}
            {r.WarningText && `\n${r.WarningText}`}
            {r.Note && `\n${r.Note}`}
          </p>
        ))}
      </div>
    </details>
  );
}
