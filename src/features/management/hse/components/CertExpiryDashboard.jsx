import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAll } from '@/shared/api/recordApi';
import { MONTHS } from '../utils/kpi';
import DashboardBoard from './DashboardBoard';

// Kode status mengikuti view HSE_CertExpiry_V
const GROUPS = {
  active: { label: 'Aktif (masih berlaku)', codes: ['OK', 'C90', 'C30'] },
  soon: { label: 'Akan expire ≤ 90 hari', codes: ['C30', 'C90'] },
  urgent: { label: 'Expire ≤ 30 hari', codes: ['C30'] },
  expired: { label: 'Sudah expired', codes: ['EX'] },
  incomplete: { label: 'Data belum lengkap', codes: ['NC', 'ND', 'NONE'] },
};
const STATUS = { OK: 'Berlaku', C90: '≤ 90 hari', C30: '≤ 30 hari', EX: 'Expired', NC: 'Tanpa nomor sertifikat', ND: 'Tanpa tanggal expired', NONE: 'Belum punya sertifikat' };
const SOURCES = { PS: 'Personil', EQ: 'Master Equipment', PE: 'Equipment Permit (manual)' };
const codeOf = (v) => v?.id ?? v;
const dateText = (v) => (v ? String(v).slice(0, 10).split('-').reverse().join('-') : '—');

export default function CertExpiryDashboard() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState({ loading: true });
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const load = useCallback(() => {
    setStatus({ loading: true });
    // View hanya memuat baris sertifikat, jadi personil tanpa sertifikat diambil terpisah
    Promise.all([
      fetchAll('hse_certexpiry_v', '$orderby=CertificateExpiry'),
      fetchAll('hse_personneltemplate', '$filter=IsActive eq true&$select=Name,AD_Org_ID&$orderby=Name'),
      fetchAll('hse_personneldetail', '$filter=IsActive eq true&$select=HSE_PersonnelTemplate_ID'),
    ])
      .then(([view, people, certificates]) => {
        const certified = new Set(certificates.map((c) => fkId(c.HSE_PersonnelTemplate_ID)));
        setRows([
          ...view.map((x) => ({ ...x, code: codeOf(x.CertStatus), source: codeOf(x.CertSource) })),
          ...people.filter((p) => !certified.has(p.id))
            .map((p) => ({ id: `none-${p.id}`, Name: p.Name, AD_Org_ID: p.AD_Org_ID, source: 'PS', code: 'NONE' })),
        ]);
        setStatus({});
      })
      .catch((e) => setStatus({ error: e.message }));
  }, []);
  useEffect(load, [load]);

  const orgId = params.get('org') || '';
  const source = params.get('source') || '';
  const group = GROUPS[params.get('group')] ? params.get('group') : 'soon';
  const select = (key, value) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  const orgs = [...new Map(rows.filter((r) => r.AD_Org_ID?.id !== undefined)
    .map((r) => [String(r.AD_Org_ID.id), r.AD_Org_ID.identifier])).entries()];
  const scoped = rows.filter((r) => (!orgId || String(r.AD_Org_ID?.id) === orgId) && (!source || r.source === source));
  const inGroup = (list, key) => list.filter((r) => GROUPS[key].codes.includes(r.code));
  const list = inGroup(scoped, group);

  // 12 bulan ke depan, dari sertifikat yang masih berlaku
  const now = new Date();
  const upcoming = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const key = d.toLocaleDateString('en-CA').slice(0, 7);
    return {
      name: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      Jumlah: inGroup(scoped, 'active').filter((r) => String(r.CertificateExpiry).startsWith(key)).length,
    };
  });

  const openPermit = async (row) => {
    try {
      const line = await idempiereApi(`/models/hse_permitequipment/${row.Record_ID}?$select=HSE_Permit_ID`);
      navigate(`/permit/${fkId(line.HSE_Permit_ID)}`);
    } catch (e) {
      setStatus({ error: e.message });
    }
  };

  return (
    <>
      <DashboardBoard stat={inGroup(scoped, 'soon').length} caption={['sertifikat akan expire', 'dalam 90 hari']}>
          <label>Sumber<select value={source} onChange={(e) => select('source', e.target.value)}>
            <option value="">Semua</option>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
          <label>Organisasi<select value={orgId} onChange={(e) => select('org', e.target.value)}>
            <option value="">Semua</option>{orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <button type="button" onClick={load} disabled={status.loading}>Muat ulang</button>
      </DashboardBoard>

      {status.error && <p role="alert" className="hsed-alert">{status.error}</p>}
      {status.loading && <p className="hsed-empty">Memuat sertifikat…</p>}

      {!status.loading && (
        <>
          <div className="hsed-cards">
            {Object.entries(GROUPS).map(([key, g]) => (
              <button type="button" key={key} aria-pressed={group === key} onClick={() => select('group', key)}>
                <span>{g.label}</span><strong>{inGroup(scoped, key).length}</strong>
              </button>
            ))}
          </div>

          <section className="hsed-panel">
            <h2>Jadwal expire 12 bulan ke depan</h2>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={upcoming} margin={{ left: -24, right: 8 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={11} /><YAxis allowDecimals={false} fontSize={12} />
                <Tooltip /><Bar dataKey="Jumlah" fill="#d97706" />
              </BarChart>
            </ResponsiveContainer>
          </section>

          <section className="hsed-panel">
            <h2>{GROUPS[group].label} ({list.length})</h2>
            {!list.length && <p className="hsed-empty">Tidak ada sertifikat pada kelompok ini.</p>}
            <ul className="hsed-docs">
              {list.map((r) => (
                <li key={r.id}>
                  <div>
                    <strong>{r.Name}</strong>
                    <span className="hsed-tag">{SOURCES[r.source] ?? r.source}</span>
                    <span className="hsed-tag">{STATUS[r.code] ?? r.code}</span>
                    <p>{[r.CertificateName, r.CertificateNo, r.DocumentNo].filter(Boolean).join(' · ') || 'Belum ada data sertifikat'}
                      {' · '}Berlaku sampai {dateText(r.CertificateExpiry)}
                      {r.CertificateExpiry && ` (${Number(r.DaysRemaining) < 0 ? `lewat ${-r.DaysRemaining}` : `sisa ${r.DaysRemaining}`} hari)`}</p>
                  </div>
                  {r.source === 'PE' && <nav><button type="button" onClick={() => openPermit(r)}>Buka Permit →</button></nav>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
