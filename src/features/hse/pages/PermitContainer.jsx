import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { PERMIT_TYPES, STATUS, TABS, fetchAll, toApi, fromApi, save, remove, getPermit, getRows, fkId } from '../api/permitApi';
import '@/css/PermitContainer.css';

// [kolom, label, jenis, wajib, sumber pilihan]
const HEADER = [
  ['DateDoc', 'Tanggal dokumen', 'date', true], ['PermitType', 'Jenis permit', 'select', true, 'types'],
  ['HSE_WorkReference_ID', 'Work reference', 'select', true, 'refs'], ['WorkLocation', 'Lokasi kerja', 'text', true],
  ['WorkSupervisor_ID', 'PIC / pengawas kerja', 'select', true, 'users'], ['Requester_ID', 'Pemohon', 'select', true, 'users'],
  ['StartTime', 'Mulai', 'datetime-local', true], ['EndTime', 'Selesai', 'datetime-local', true],
  ['HSE_HIRA_ID', 'HIRA', 'select', false, 'hiras'], ['HIRAExceptionReason', 'Alasan tanpa HIRA', 'text'],
  ['Description', 'Uraian pekerjaan', 'text', true],
];
const NUMERIC = ['HSE_WorkReference_ID', 'WorkSupervisor_ID', 'Requester_ID', 'HSE_HIRA_ID'];
const EMPTY_ROWS = { equipment: [], checklist: [], monitor: [] };
const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-slate-900 disabled:bg-slate-100 disabled:text-slate-500';
const btn = 'permit-btn rounded-lg border border-slate-900 px-4 py-2 text-sm font-semibold disabled:opacity-40';
const today = () => new Date().toLocaleDateString('en-CA');
const newHeader = () => ({ DateDoc: today(), PermitType: 'HW', Requester_ID: getLoginInfo().userId ?? '' });
const option = (r) => [r.id, [r.DocumentNo, r.Name || r.Description].filter(Boolean).join(' - ')];

export default function PermitContainer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(newHeader);
  const [rows, setRows] = useState(EMPTY_ROWS);
  const [deleted, setDeleted] = useState([]);
  const [tab, setTab] = useState('equipment');
  const [collapsed, setCollapsed] = useState(false);
  const [options, setOptions] = useState({ types: Object.entries(PERMIT_TYPES), users: [], refs: [], hiras: [], permits: [] });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const fail = (e) => setMessage({ error: true, text: e.message });
  const status = doc ? fkId(doc.HSEStatus) : 'DR';
  const docStatus = doc ? fkId(doc.DocStatus) : 'DR';
  const headerOpen = ['DR', 'NA', 'IN'].includes(docStatus);
  const tabOpen = !!doc && TABS[tab].open.includes(status);

  const load = useCallback(async () => {
    setDeleted([]);
    if (!id) { setDoc(null); setHeader(newHeader()); setRows(EMPTY_ROWS); return; }
    const d = await getPermit(id);
    setDoc(d);
    setHeader(Object.fromEntries(HEADER.map(([f, , t]) => [f, t === 'select' ? fkId(d[f]) ?? '' : fromApi(d[f], t)])));
    const [equipment, checklist, monitor] = await Promise.all(Object.keys(TABS).map((k) => getRows(k, id)));
    setRows({ equipment, checklist, monitor });
  }, [id]);

  useEffect(() => { load().catch(fail); }, [load]);
  useEffect(() => {
    Promise.all([
      fetchAll('ad_user', '$filter=IsActive eq true&$select=Name&$orderby=Name'),
      fetchAll('hse_workreference', "$filter=HSEStatus eq 'AP'"),
      fetchAll('hse_hira', "$filter=HSEStatus eq 'AP'"),
      fetchAll('hse_permit', '$orderby=Created desc'),
    ]).then(([u, w, h, p]) => setOptions((o) => ({ ...o, users: u.map(option), refs: w.map(option), hiras: h.map(option), permits: p.map(option) })))
      .catch(fail);
  }, [id]);

  const editRow = (key, field, value) => setRows((s) => ({ ...s, [tab]: s[tab].map((r) => r.key === key ? { ...r, [field]: value, dirty: true } : r) }));
  const addRow = () => setRows((s) => ({ ...s, [tab]: [...s[tab], {
    key: `new-${Date.now()}`, dirty: true,
    ...(tab === 'monitor' ? { DateTrx: `${today()}T${new Date().toTimeString().slice(0, 5)}`, Note: '' }
      : { SeqNo: Math.max(0, ...s[tab].map((r) => Number(r.SeqNo))) + 10, Name: '' }),
  }] }));
  const dropRow = (row) => {
    if (row.id) setDeleted((d) => [...d, { tab, id: row.id }]);
    setRows((s) => ({ ...s, [tab]: s[tab].filter((r) => r.key !== row.key) }));
  };

  async function persist() {
    const missing = HEADER.filter(([f, , , req]) => req && !header[f]).map(([, label]) => label);
    if (missing.length) throw new Error(`Lengkapi dulu: ${missing.join(', ')}`);
    let permitId = doc?.id;
    if (headerOpen) {
      const body = Object.fromEntries(HEADER.map(([f, , t]) => [f, NUMERIC.includes(f) ? Number(header[f]) || null : toApi(header[f], t)]));
      // REST menolak null pada field lookup: lewati bila memang kosong, kirim -1 untuk mengosongkan
      for (const f of NUMERIC) {
        if (body[f] !== null) continue;
        if (fkId(doc?.[f]) == null) delete body[f];
        else body[f] = -1;
      }
      if (!permitId) body.AD_Org_ID = getLoginInfo().orgId;
      permitId = (await save('hse_permit', permitId, body)).id;
    }
    // Dokumen baru: checklist & equipment dibuat server dari template
    for (const d of deleted) await remove(TABS[d.tab].table, d.id);
    for (const [key, { table, cols, open }] of Object.entries(TABS)) {
      if (!open.includes(status)) continue;
      for (const row of rows[key].filter((r) => r.dirty)) {
        const body = Object.fromEntries(cols.map(([f, , t]) => [f, t === 'check' ? !!row[f] : t === 'number' ? Number(row[f]) : toApi(row[f], t)]));
        if (!row.id) Object.assign(body, { HSE_Permit_ID: permitId, AD_Org_ID: fkId(doc.AD_Org_ID) });
        await save(table, row.id, body);
      }
    }
    return permitId;
  }

  async function run(submit) {
    setBusy(true); setMessage(null);
    try {
      const permitId = await persist();
      if (submit) await save('hse_permit', permitId, { 'doc-action': docStatus === 'NA' ? 'PR' : 'CO' });
      setMessage({ text: submit ? 'Permit diajukan untuk review.' : 'Permit disimpan.' });
      if (String(permitId) !== id) navigate(`/permit/${permitId}`); else await load();
    } catch (e) {
      fail(e);
      // Tiap baris disimpan terpisah: samakan lagi dengan server agar tidak POST ganda
      if (doc) await load().catch(() => {});
    } finally { setBusy(false); }
  }

  const { cols, noDelete, label } = TABS[tab];
  const mandatory = rows.checklist.filter((r) => r.IsMandatory);

  return (
    <div className="permit-page h-full overflow-y-auto bg-slate-50 p-4 text-slate-800">
      <div className="permit-wrap">
        <div className="permit-toolbar flex flex-wrap items-center gap-2">
          <div className="permit-title mr-auto">
            <h1 className="text-xl font-bold">Permit to Work</h1>
            <p className="text-sm text-slate-500">{doc?.DocumentNo || 'Dokumen baru'}, {STATUS[status] || status}</p>
          </div>
          <select aria-label="Buka permit" className={`${inputCls} max-w-56`} value={id || ''} onChange={(e) => navigate(e.target.value ? `/permit/${e.target.value}` : '/permit')}>
            <option value="">Permit baru</option>
            {options.permits.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className={btn} disabled={busy} onClick={() => run(false)}>Simpan</button>
          <button className={`${btn} bg-slate-900 text-white`} disabled={busy || !doc || !headerOpen} onClick={() => run(true)}>Ajukan</button>
        </div>

        {message && <div role="alert" className={`permit-alert rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</div>}

        <section className="permit-form grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
          {HEADER.map(([f, text, type, req, source]) => {
            const props = { className: inputCls, value: header[f] ?? '', disabled: !headerOpen, onChange: (e) => setHeader((h) => ({ ...h, [f]: e.target.value })) };
            return (
              <label key={f} className={`${f === 'Description' ? 'permit-wide' : ''} ${source && source !== 'types' ? 'permit-ref' : ''}`}>
                <span className="permit-label"><span className="permit-label-text">{text}</span>{req && <span className="text-rose-500"> *</span>}</span>
                {type === 'select'
                  ? <select {...props}><option value="">Pilih...</option>{options[source].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  : <input type={type} {...props} />}
              </label>
            );
          })}
        </section>

        <section className={`permit-detail ${collapsed ? 'is-collapsed' : ''} overflow-hidden rounded-2xl border border-slate-200 bg-white`}>
          <div className="permit-tabs flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2">
            {Object.entries(TABS).map(([k, t]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setCollapsed(false); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === k ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>{t.label} ({rows[k].length})</button>
            ))}
            <button className={`${btn} ml-auto`} disabled={!tabOpen || busy} onClick={addRow}>Tambah {label.toLowerCase()}</button>
            <button type="button" className="permit-toggle" aria-expanded={!collapsed} aria-label={collapsed ? 'Buka detail' : 'Tutup detail'} title={collapsed ? 'Buka detail' : 'Tutup detail'} onClick={() => setCollapsed((c) => !c)}>
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={collapsed ? 'M3 10l5-5 5 5' : 'M3 6l5 5 5-5'} /></svg>
            </button>
          </div>
          {tab === 'checklist' && <p className="permit-count px-4 pt-3 text-xs font-semibold">{mandatory.filter((r) => r.IsChecked).length} dari {mandatory.length} item wajib sudah dicek</p>}
          <div className="permit-table overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-slate-500"><tr>{cols.map(([f, l]) => <th key={f} className="p-3">{l}</th>)}<th /></tr></thead>
              <tbody>
                {rows[tab].map((row) => (
                  <tr key={row.key} className="border-t border-slate-100">
                    {cols.map(([f, l, t]) => (
                      <td key={f} className={`p-2 ${t === 'number' ? 'w-20' : ''}`}>
                        {t === 'check'
                          ? <input type="checkbox" aria-label={l} className="size-4 accent-slate-900" checked={!!row[f]} disabled={!tabOpen} onChange={(e) => editRow(row.key, f, e.target.checked)} />
                          : <input type={t} aria-label={l} className={inputCls} value={row[f] ?? ''} disabled={!tabOpen} onChange={(e) => editRow(row.key, f, e.target.value)} />}
                      </td>
                    ))}
                    <td className="p-2">{tabOpen && (!noDelete || !row.id) && <button className="text-sm text-rose-600" onClick={() => dropRow(row)}>Hapus</button>}</td>
                  </tr>
                ))}
                {!rows[tab].length && <tr><td colSpan={cols.length + 1} className="permit-empty p-6 text-center text-slate-500">
                  {!doc ? 'Simpan header dulu. Checklist dan equipment terisi otomatis dari template.' : tab === 'monitor' && !tabOpen ? 'Monitoring bisa diisi setelah permit aktif.' : 'Belum ada data.'}
                </td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}