import React, { useEffect, useState } from 'react';
import { fkId, idempiereApi } from '@/api/idempiereApi';
import { fetchAll } from '../api/permitApi';

const HOUR = 3600000;
const format = (v) => (v ? new Date(v).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const older = (v, hours) => !v || Date.now() - new Date(v).getTime() > hours * HOUR;

// 20 perubahan terakhir, dimuat saat dibuka
function History({ locationId }) {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = (e) => {
    if (!e.currentTarget.open) return;
    setFailed(false);
    idempiereApi(`/models/hse_weatherlocationdetail?$filter=HSE_WeatherLocation_ID eq ${locationId}&$orderby=CheckedAt desc&$top=20`)
      .then((res) => setRows(res.records ?? []))
      .catch(() => setFailed(true));
  };

  return (
    <details onToggle={load}>
      <summary>Riwayat perubahan</summary>
      <div style={{ maxHeight: 180, overflow: 'auto' }}>
        {failed && <p>Riwayat gagal dimuat.</p>}
        {!failed && rows?.length === 0 && <p>Belum ada riwayat.</p>}
        {!failed && rows?.map((r) => (
          <p key={r.id} style={{ padding: '4px 0', borderBottom: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>
            <strong>{format(r.CheckedAt)}</strong> · {r.WeatherStatus?.identifier ?? r.WeatherStatus}
            {r.WeatherDesc && ` · ${r.WeatherDesc}, ${r.Temperature} °C, angin ${r.WindSpeed} km/jam`}
            {r.WarningText && `\n${r.WarningText}`}
            {r.FetchError && `\n${r.FetchError}`}
          </p>
        ))}
      </div>
    </details>
  );
}

function Location({ data }) {
  // Data basi tidak boleh terbaca sebagai "aman"
  const warningStale = older(data.WarningCheckedAt, 1);
  const warning = data.WarningText && (!data.WarningExpires || new Date(data.WarningExpires) > new Date()) ? data.WarningText : '';
  const forecastStale = older(data.FetchedAt, 13);
  const tone = warning ? 'bg-rose-50 text-rose-700' : warningStale || forecastStale ? 'bg-amber-50 text-amber-800' : 'bg-cyan-50 text-neutral-800';
  return (
    <div className={`rounded-lg text-sm ${tone}`} style={{ padding: 12, marginTop: 8 }}>
      <p>
        <strong>{data.Name}</strong>:{' '}
        {forecastStale ? 'prakiraan tidak tersedia' : `${data.WeatherDesc}, ${data.Temperature} °C, angin ${data.WindSpeed} km/jam (prakiraan ${format(data.ForecastTime)})`}
      </p>
      {warning && <p style={{ whiteSpace: 'pre-wrap' }}><strong>Peringatan dini:</strong> {warning}</p>}
      <p>
        {warningStale ? 'Status peringatan dini tidak diketahui. ' : !warning && 'Tidak ada peringatan dini aktif saat dicek. '}
        Dicek {format(data.WarningCheckedAt)}. Sumber: BMKG.
      </p>
      {!forecastStale && data.Forecast && (
        <details><summary>Prakiraan 24 jam</summary><p style={{ whiteSpace: 'pre-wrap' }}>{data.Forecast}</p></details>
      )}
      <History locationId={data.id} />
    </div>
  );
}

export default function WeatherBanner({ workReferenceId }) {
  const [state, setState] = useState({ rows: [], failed: false });

  useEffect(() => {
    const load = () => fetchAll('hse_weatherlocation', '$filter=IsActive eq true&$orderby=Name')
      .then((rows) => setState({ rows, failed: false }))
      .catch(() => setState({ rows: [], failed: true }));
    load();
    const timer = setInterval(load, 5 * 60000);
    return () => clearInterval(timer);
  }, []);

  // Lokasi khusus Work Reference; bila tidak ada, pakai lokasi umum
  const own = state.rows.filter((r) => workReferenceId && String(fkId(r.HSE_WorkReference_ID)) === String(workReferenceId));
  const shown = own.length ? own : state.rows.filter((r) => !r.HSE_WorkReference_ID);

  return (
    <div style={{ margin: '8px 24px 0' }}>
      {state.failed && <p className="rounded-lg text-sm bg-amber-50 text-amber-800" style={{ padding: 12 }}>Data cuaca tidak tersedia.</p>}
      {shown.map((r) => <Location key={r.id} data={r} />)}
    </div>
  );
}
