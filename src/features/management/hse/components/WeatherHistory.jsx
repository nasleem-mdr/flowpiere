import React, { useEffect, useState } from 'react';
import { fetchAll, fromApi } from '@/shared/api/recordApi';

// Jam dinding dari server, tanpa geser zona waktu
const time = (v) => (v ? String(fromApi(v, 'datetime-local')).replace('T', ' ') : '-');
const text = (v) => v?.identifier ?? v ?? '-';
const COLS = [
  ['Created', 'Dicatat', time], ['SnapshotStatus', 'Status PTW'], ['LocationName', 'Lokasi'], ['WeatherStatus', 'Status Cuaca'],
  ['WeatherDesc', 'Cuaca'], ['Temperature', 'Suhu (°C)'], ['WindSpeed', 'Angin (km/jam)'], ['ForecastTime', 'Waktu Prakiraan', time],
  ['WarningText', 'Peringatan Dini'], ['WarningCheckedAt', 'Peringatan Dicek', time], ['FetchedAt', 'Data Diambil', time], ['Note', 'Catatan'],
];

// Tab Weather pada PTW: snapshot cuaca (bukti, hanya baca)
export default function WeatherHistory({ permitId, stamp }) {
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('');

  useEffect(() => {
    setRows([]);
    if (!permitId) { setState(''); return undefined; }
    let active = true;
    setState('Memuat...');
    fetchAll('hse_weathersnapshot', `$filter=HSE_Permit_ID eq ${permitId}&$orderby=Created`)
      .then((r) => { if (active) { setRows(r); setState(''); } })
      .catch(() => active && setState('Riwayat cuaca gagal dimuat'));
    return () => { active = false; };
  }, [permitId, stamp]);

  return (
    <div className="overflow-x-auto" style={{ padding: '12px clamp(16px, 4vw, 56px) 24px' }}>
      <table className="w-full min-w-[1200px] text-sm">
        <thead><tr>{COLS.map(([f, l]) => <th key={f} className="p-1 text-left font-normal">{l}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-slate-200">
              {COLS.map(([f, , format = text]) => <td key={f} className="p-1 align-top" style={{ whiteSpace: 'pre-wrap' }}>{format(r[f])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="p-6 text-center text-neutral-500">
          {state || (permitId ? 'Belum ada data. Cuaca dicatat otomatis saat PTW diajukan atau statusnya berubah.' : 'Simpan header dulu.')}
        </p>
      )}
    </div>
  );
}
