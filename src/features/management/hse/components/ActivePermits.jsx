import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fkId } from '@/api/idempiereApi';
import { fetchAll } from '@/shared/api/recordApi';
import { PERMIT_TYPES } from '../api/permitApi';
import { weatherState, locationsFor } from '../utils/weatherStatus';

const format = (v) => (v ? new Date(v).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-');

export default function ActivePermits({ orgId }) {
  const [state, setState] = useState({ loading: true, permits: [], locations: [] });
  const ref = useRef(null);
  const navigate = useNavigate();

  const load = useCallback(() => Promise.all([
    fetchAll('hse_permit', "$filter=IsActive eq true and HSEStatus eq 'AC'&$orderby=EndTime"),
    // Cuaca gagal dimuat: permit tetap tampil dengan status "tidak diketahui"
    fetchAll('hse_weatherlocation', '$filter=IsActive eq true&$orderby=Name').catch(() => []),
  ])
    .then(([permits, locations]) => setState({ permits, locations }))
    // Gagal refresh: baris terakhir dipertahankan agar tombol STOP tidak hilang
    .catch((e) => setState((s) => ({ ...s, loading: false, error: e.message }))), []);

  useEffect(() => {
    load(); // bagian ini bisa berada di luar layar saat dashboard dibuka
    const timer = setInterval(load, 60000);
    // Tab tetap ter-mount: muat ulang setiap kali dashboard terlihat lagi (mis. sesudah Suspend)
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && load());
    observer.observe(ref.current);
    return () => { clearInterval(timer); observer.disconnect(); };
  }, [load]);

  const rank = { danger: 0, unknown: 1, safe: 2 };
  const items = state.permits
    .filter((p) => !orgId || String(fkId(p.AD_Org_ID)) === orgId)
    .map((p) => {
      const weather = locationsFor(state.locations, fkId(p.HSE_WorkReference_ID)).map((l) => ({ ...l, ...weatherState(l) }));
      const level = weather.length ? weather.map((w) => w.level).sort((a, b) => rank[a] - rank[b])[0] : 'unknown';
      return { p, weather, level };
    })
    .sort((a, b) => rank[a.level] - rank[b.level]);

  const suspend = ({ p, weather }) => {
    const note = weather.filter((w) => w.warning).map((w) => `${w.Name}: ${w.warning}`).join('\n');
    navigate(`/permit/${p.id}`, { state: { suspend: Date.now(), note: note.slice(0, 2000) } });
  };

  return (
    <section ref={ref} className="hsed-panel hsed-ptw">
      <h2>Permit to Work aktif ({items.length})</h2>
      {state.error && <p role="alert" className="hsed-alert">Gagal memuat permit: {state.error}</p>}
      {!state.error && !items.length && <p className="hsed-empty">{state.loading ? 'Memuat…' : 'Tidak ada permit aktif.'}</p>}
      {items.map(({ p, weather, level }) => {
        const warnings = weather.filter((w) => w.warning);
        const text = level === 'danger'
          ? warnings.map((w) => (weather.length > 1 ? `${w.Name}: ${w.warning}` : w.warning)).join('\n')
          : level === 'safe' ? 'No warning' : 'Status tidak diketahui';
        return (
          <article key={p.id} className={`ptw-row is-${level}`}>
            <Link to={`/permit/${p.id}`} className="ptw-box ptw-permit" title={p.WorkLocation}>
              <span>{p.DocumentNo}</span>
              <span className="ptw-clamp">{p.Description || PERMIT_TYPES[fkId(p.PermitType)]}</span>
              {p.EndTime && new Date(p.EndTime) < new Date() && <small>Lewat waktu selesai {format(p.EndTime)}</small>}
            </Link>
            <div className="ptw-box ptw-warning">
              <span>Warning :</span>
              <span className="ptw-clamp">{text}</span>
            </div>
            <div className="ptw-box ptw-weather">
              {!weather.length && <p>Data cuaca tidak tersedia.</p>}
              {weather.map((w) => (
                <div key={w.id}>
                  <p>{w.Name}: {w.forecastStale ? 'prakiraan tidak tersedia' : `${w.WeatherDesc}, ${w.Temperature} °C, angin ${w.WindSpeed} km/jam (prakiraan ${format(w.ForecastTime)})`}</p>
                  <p>{w.warningStale ? 'Status peringatan dini tidak diketahui. ' : !w.warning && 'Tidak ada peringatan dini aktif saat dicek. '}Dicek {format(w.WarningCheckedAt)}. Sumber: BMKG.</p>
                  {!w.forecastStale && w.Forecast && (
                    <details><summary>Prakiraan 24 jam</summary><p className="ptw-forecast">{w.Forecast}</p></details>
                  )}
                </div>
              ))}
            </div>
            <button type="button" className="ptw-stop" aria-label={`STOP (suspend) permit ${p.DocumentNo}`} onClick={() => suspend({ p, weather })}>STOP</button>
          </article>
        );
      })}
    </section>
  );
}
