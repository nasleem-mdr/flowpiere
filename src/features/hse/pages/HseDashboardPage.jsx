import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { idempiereApi } from '@/api/idempiereApi';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import '@/css/WorkflowApproval.css';
import '@/css/HseDashboard.css';
import { fetchAll } from '../shared/api/permitApi';
import ActivePermits from '../shared/components/ActivePermits';
import KpiSources from '../shared/components/KpiSources';
import CertExpiryDashboard from '../shared/components/CertExpiryDashboard';
import DashboardBoard, { TABS } from '../shared/components/DashboardBoard';
import { METRICS, MONTHS, monthKey, monthsWithoutLti, summarize } from '../shared/utils/kpi';

const num = (v, digits = 0) => (v === null ? '—' : v.toLocaleString('id-ID', { maximumFractionDigits: digits }));
const CARDS = ['IncidentCount', 'RecordableCount', 'LostTimeCount', 'NearMissCount', 'SeoCount', 'CapaCount', 'ManHours'];

function KpiDashboard() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState({ loading: true });
  // Pilihan disimpan di URL, jadi tombol Kembali dari dokumen mengembalikan tampilan yang sama
  const [params, setParams] = useSearchParams();

  const load = useCallback(() => {
    setStatus({ loading: true });
    fetchAll('hse_kpi_v', '$orderby=DateDoc')
      .then((r) => { setRows(r); setStatus({}); })
      .catch((e) => setStatus({ error: e.message }));
  }, []);
  useEffect(load, [load]);

  const thisYear = new Date().getFullYear();
  const year = Number(params.get('year')) || thisYear;
  const orgId = params.get('org') || '';
  const month = Number(params.get('month')) || 0;
  const metric = METRICS[params.get('metric')] ? params.get('metric') : 'IncidentCount';
  const select = (changes) => setParams((current) => {
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    return next;
  }, { replace: true });

  const docsRef = useRef(null);
  // Daftar dokumen ada di bawah halaman: bawa user ke sana setelah memilih angka
  const show = (changes) => {
    select(changes);
    docsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const [unreviewed, setUnreviewed] = useState(0);
  useEffect(() => {
    let alive = true;
    const filter = `IsActive eq true and IsReviewed eq false and DateDoc ge '${year}-01-01' and DateDoc lt '${year + 1}-01-01'${orgId ? ` and AD_Org_ID eq ${orgId}` : ''}`;
    idempiereApi(`/models/hse_manhours?$filter=${filter}&$top=1`)
      .then((r) => alive && setUnreviewed(r['row-count'] || 0))
      // Plugin lama belum punya kolom review: sembunyikan saja keterangannya
      .catch(() => alive && setUnreviewed(0));
    return () => { alive = false; };
  }, [year, orgId, rows]);

  const orgs = [...new Map(rows.filter((r) => r.AD_Org_ID?.id !== undefined)
    .map((r) => [String(r.AD_Org_ID.id), r.AD_Org_ID.identifier])).entries()];
  const scoped = orgId ? rows.filter((r) => String(r.AD_Org_ID?.id) === orgId) : rows;
  const years = [...new Set([thisYear, year, ...scoped.map((r) => Number(monthKey(r).slice(0, 4)))])].sort((a, b) => b - a);
  const inYear = scoped.filter((r) => monthKey(r).startsWith(`${year}-`));
  const total = summarize(inYear);
  const monthly = MONTHS.map((name, i) => ({
    name, month: i + 1, ...summarize(inYear.filter((r) => Number(monthKey(r).slice(5)) === i + 1)),
  }));
  const safeMonths = monthsWithoutLti(scoped);
  // Klik di batang (bukan di area grafik) agar berlaku juga untuk ketukan layar sentuh
  const openBar = (key) => (_, index) => show({ metric: key, month: index + 1 });

  return (
    <>
      <DashboardBoard stat={safeMonths ?? '—'} caption={['bulan berturut-turut', 'tanpa Lost Time Injury']}>
          <label>Tahun<select value={year} onChange={(e) => select({ year: e.target.value, month: '' })}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
          <label>Organisasi<select value={orgId} onChange={(e) => select({ org: e.target.value })}>
            <option value="">Semua</option>{orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <button type="button" onClick={load} disabled={status.loading}>Muat ulang</button>
      </DashboardBoard>

      {status.error && <p role="alert" className="hsed-alert">Gagal memuat KPI: {status.error}</p>}
      {status.loading && <p className="hsed-empty">Memuat KPI…</p>}

      {!status.loading && !status.error && (
        <>
          {unreviewed > 0 && (
            <p className="hsed-empty">{unreviewed} baris Man Hours tahun {year} belum direview, jadi TRIR dan LTIFR masih bisa berubah. <Link to="/hse/man-hours">Review Man Hours</Link></p>
          )}

          <div className="hsed-cards">
            {CARDS.map((key) => (
              <button type="button" key={key} aria-pressed={metric === key} onClick={() => show({ metric: key, month: '' })}>
                <span>{METRICS[key].label}</span><strong>{num(total[key])}</strong>
              </button>
            ))}
          </div>

          <div className="hsed-rates">
            {[['TRIR', total.TRIR, 'recordable per 200.000 jam'], ['LTIFR', total.LTIFR, 'LTI per 1.000.000 jam']].map(([name, value, help]) => (
              <div key={name} className="hsed-panel">
                <h2>{name}</h2><strong>{num(value, 2)}</strong>
                <p>{value === null ? 'Man Hours belum diisi' : help}</p>
              </div>
            ))}
            {[['Penutupan SEO', total.SeoClosureRate, total.SeoClosedCount, total.SeoCount], ['Penutupan CAPA', total.CapaClosureRate, total.CapaClosedCount, total.CapaCount]].map(([name, value, done, all]) => (
              <div key={name} className="hsed-panel">
                <h2>{name}</h2><strong>{value === null ? '—' : `${num(value, 1)}%`}</strong>
                <div className="hsed-meter" role="img" aria-label={`${done} dari ${all} ditutup`}><i style={{ width: `${value || 0}%` }} /></div>
                <p>{num(done)} dari {num(all)} ditutup</p>
              </div>
            ))}
          </div>
        </>
      )}

      <ActivePermits orgId={orgId} />

      {!status.loading && !status.error && (
        <>
          <div className="hsed-charts">
            <section className="hsed-panel">
              <h2>Kejadian per bulan</h2>
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={monthly} margin={{ left: -24, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip /><Legend />
                  <Bar dataKey="SeoCount" name="SEO" cursor="pointer" onClick={openBar('SeoCount')} fill="#22d3ee" />
                  <Bar dataKey="IncidentCount" name="Insiden" cursor="pointer" onClick={openBar('IncidentCount')} fill="#e11d48" />
                  <Bar dataKey="CapaCount" name="CAPA" cursor="pointer" onClick={openBar('CapaCount')} fill="#64748b" />
                  <Line dataKey="NearMissCount" name="Near Miss" stroke="#d97706" strokeWidth={3} />
                </ComposedChart>
              </ResponsiveContainer>
            </section>
            <section className="hsed-panel">
              <h2>Tren TRIR dan LTIFR</h2>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={monthly} margin={{ left: -24, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" fontSize={12} /><YAxis fontSize={12} />
                  <Tooltip formatter={(v) => num(v, 2)} /><Legend />
                  <Line dataKey="TRIR" stroke="#0f172a" strokeWidth={2} />
                  <Line dataKey="LTIFR" stroke="#e11d48" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </section>
          </div>

          <section className="hsed-panel">
            <h2>Rekap bulanan</h2>
            <p className="hsed-hint">Klik angka untuk melihat dokumen sumbernya.</p>
            <div className="hsed-scroll">
              <table>
                <thead><tr><th>Bulan</th>{CARDS.map((k) => <th key={k}>{METRICS[k].label}</th>)}</tr></thead>
                <tbody>
                  {monthly.map((m) => (
                    <tr key={m.name} className={m.month === month ? 'is-active' : ''}>
                      <th scope="row">{m.name}</th>
                      {CARDS.map((k) => (
                        <td key={k}>{m[k]
                          ? <button type="button" aria-label={`${METRICS[k].label} ${m.name}: ${m[k]}`} onClick={() => show({ metric: k, month: m.month })}>{num(m[k])}</button>
                          : <span>0</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div ref={docsRef}>
            <KpiSources metric={metric} year={year} month={month} orgId={orgId} />
          </div>
        </>
      )}
    </>
  );
}

const DASHBOARDS = { kpi: KpiDashboard, cert: CertExpiryDashboard };

export default function HseDashboardPage() {
  const [params] = useSearchParams();
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'kpi';
  const Content = DASHBOARDS[tab];
  return (
    <div className="hsed">
      <Content />
    </div>
  );
}
