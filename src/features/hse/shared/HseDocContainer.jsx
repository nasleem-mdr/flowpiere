import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { idempiereApi } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { fetchAll, toApi, fromApi, save, remove, fkId } from '../permit/api/permitApi';
import { FORMS, LISTS } from './hseForms';
import SeoHeader from './SeoHeader';
import '@/css/PermitContainer.css';
import '@/css/SeoForm.css';

const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-slate-900 disabled:bg-slate-100 disabled:text-slate-500';
const btn = 'permit-btn rounded-lg border border-slate-900 px-4 py-2 text-sm font-semibold disabled:opacity-40';
const today = () => new Date().toLocaleDateString('en-CA');
const now = () => `${today()}T${new Date().toTimeString().slice(0, 5)}`;
const option = (r) => [r.id, [r.DocumentNo, r.Name || r.Description || r.Summary].filter(Boolean).join(' - ')];
const latest = async (table, filter) => (await idempiereApi(`/models/${table}?${filter ? `$filter=${filter}&` : ''}$orderby=Created desc&$top=100`)).records.map(option);

const read = (fields, record) => Object.fromEntries(fields.map(([f, , t]) =>
  [f, t === 'ref' || t === 'select' ? fkId(record[f]) ?? '' : fromApi(record[f], t)]));
const write = (fields, values) => Object.fromEntries(fields.map(([f, , t, , source, show]) => {
  if (show && !show(values)) return [f, null];
  const v = values[f];
  if (t === 'ref' || t === 'number' || source === 'scale') return [f, v === '' || v == null ? null : Number(v)];
  return [f, toApi(v, t)];
}));
const missing = (fields, values) => fields.filter(([f, , , req, , show]) =>
  (!show || show(values)) && (typeof req === 'function' ? req(values) : req) && (values[f] === '' || values[f] == null)).map(([, label]) => label);

function Field({ field: [, label, type, req, source], values, options, disabled, onChange, value }) {
  const props = { className: inputCls, value: value ?? '', disabled, onChange: (e) => onChange(e.target.value) };
  const required = typeof req === 'function' ? req(values) : req;
  return (
    <label className={type === 'textarea' ? 'is-wide' : type === 'ref' ? 'permit-ref' : ''}>
      <span className="permit-label"><span className="permit-label-text">{label}</span>{required && <span className="text-rose-500"> *</span>}</span>
      {type === 'select' || type === 'ref'
        ? <select {...props}><option value="">Pilih...</option>{(LISTS[source] || options[source] || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        : type === 'textarea' ? <textarea rows={3} {...props} />
        : <input type={type} {...props} />}
    </label>
  );
}

export default function HseDocContainer({ kind }) {
  const { title, table, path, defaults, fields, lines } = FORMS[kind];
  const { id } = useParams();
  const navigate = useNavigate();
  const newHeader = useCallback(() => ({ ...defaults, DateDoc: today(), ...(kind === 'seo' && { EventDate: now() }) }), [defaults, kind]);
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(newHeader);
  const [rows, setRows] = useState([]);
  const [deleted, setDeleted] = useState([]);
  const [options, setOptions] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const fail = (e) => setMessage({ error: true, text: e.message });
  const docStatus = doc ? fkId(doc.DocStatus) : 'DR';
  const open = ['DR', 'NA', 'IN'].includes(docStatus);
  const linesOpen = !!doc && fkId(doc.HSEStatus) === 'DR';

  const load = useCallback(async () => {
    setDeleted([]);
    if (!id) { setDoc(null); setHeader(newHeader()); setRows([]); return; }
    const d = await idempiereApi(`/models/${table}/${id}`);
    const children = lines ? await fetchAll(lines.table, `$filter=${lines.parent} eq ${id}&$orderby=SeqNo`) : [];
    setDoc(d);
    setHeader(read(fields, d));
    setRows(children.map((r) => ({ ...read(lines.fields, r), key: r.id, id: r.id,
      risk: [r.InitialRisk, r.ResidualRisk].map((x) => x?.identifier || x || '-') })));
  }, [id, table, fields, lines, newHeader]);

  useEffect(() => { load().catch(fail); }, [load]);

  const put = (name, promise) => promise.then((list) => setOptions((o) => ({ ...o, [name]: list }))).catch(fail);
  useEffect(() => {
    put('docs', latest(table));
    if (fields.some((f) => f[4] === 'users')) put('users', fetchAll('ad_user', '$filter=IsActive eq true&$select=Name&$orderby=Name').then((r) => r.map(option)));
    if (kind === 'hira') put('refs', latest('hse_workreference', "HSEStatus eq 'AP'"));
  }, [id, kind]);
  const source = header.SourceType;
  useEffect(() => {
    if (source === 'PO' || source === 'SO') put('orders', latest('c_order', `IsSOTrx eq ${source === 'SO'} and (DocStatus eq 'CO' or DocStatus eq 'CL')`));
    if (source === 'PJ') put('projects', latest('c_project'));
    if (source === 'RQ') put('requests', latest('r_request'));
  }, [source]);

  const change = (f, v) => setHeader((h) => ({ ...h, [f]: v, ...(f === 'SourceType' && { C_Order_ID: '' }) }));
  const editRow = (key, f, v) => setRows((s) => s.map((r) => (r.key === key ? { ...r, [f]: v, dirty: true } : r)));
  const addRow = () => setRows((s) => [...s, { key: `new-${Date.now()}`, dirty: true, SeqNo: Math.max(0, ...s.map((r) => Number(r.SeqNo))) + 10 }]);
  const dropRow = (row) => {
    if (row.id) setDeleted((d) => [...d, row.id]);
    setRows((s) => s.filter((r) => r.key !== row.key));
  };

  async function persist() {
    const empty = open ? missing(fields, header) : [];
    if (linesOpen) rows.forEach((r, i) => empty.push(...missing(lines?.fields || [], r).map((l) => `${l} (baris ${i + 1})`)));
    if (empty.length) throw new Error(`Lengkapi dulu: ${empty.join(', ')}`);
    let docId = doc?.id;
    if (open) {
      let body = write(fields, header);
      if (!docId) {
        body = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null));
        body.AD_Org_ID = getLoginInfo().orgId;
      }
      docId = (await save(table, docId, body)).id;
    }
    if (linesOpen) {
      for (const rowId of deleted) {
        await remove(lines.table, rowId);
        setDeleted((d) => d.filter((x) => x !== rowId));
      }
      for (const row of rows.filter((r) => r.dirty)) {
        const body = write(lines.fields, row);
        if (!row.id) Object.assign(body, { [lines.parent]: docId, AD_Org_ID: fkId(doc.AD_Org_ID) });
        const saved = await save(lines.table, row.id, body);
        // Tandai tersimpan agar tidak POST ganda bila baris berikutnya gagal
        setRows((s) => s.map((r) => (r.key === row.key ? { ...r, id: saved.id, dirty: false } : r)));
      }
    }
    return docId;
  }

  async function run(submit) {
    setBusy(true); setMessage(null);
    let docId;
    try {
      docId = await persist();
      if (submit) await save(table, docId, { 'doc-action': docStatus === 'NA' ? 'PR' : 'CO' });
      setMessage({ text: submit ? `${title} diajukan.` : `${title} disimpan.` });
      if (String(docId) === id) await load();
    } catch (e) {
      fail(e);
    } finally {
      if (docId && String(docId) !== id) navigate(`${path}/${docId}`);
      setBusy(false);
    }
  }

  const openDoc = (value) => { setMessage(null); navigate(value ? `${path}/${value}` : path); };

  if (kind === 'seo') return (
    <div className="seo-page">
      <div className="seo-card">
        <SeoHeader />
        <div className="seo-bar">
          <div className="seo-doc">
            <select aria-label="Nomor dokumen" className={inputCls} value={id || ''} onChange={(e) => openDoc(e.target.value)}>
              <option value="">Dokumen baru</option>
              {(options.docs || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <span className="text-sm">/ {doc ? doc.HSEStatus?.identifier || fkId(doc.HSEStatus) : 'Draft'}</span>
          </div>
          <button disabled={busy || !open} onClick={() => run(false)}>Simpan</button>
          <button disabled={busy || !doc || !open} onClick={() => run(true)}>Ajukan</button>
        </div>
        {message && <div role="alert" className={`seo-alert rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</div>}
        <section className="seo-grid">
          {fields.map((f) => (
            <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open} onChange={(v) => change(f[0], v)} />
          ))}
        </section>
      </div>
    </div>
  );

  return (
    <div className="permit-page h-full overflow-y-auto bg-slate-50 p-4 text-slate-800">
      <div className="permit-wrap">
        <div className="permit-toolbar flex flex-wrap items-center gap-2">
          <div className="permit-title mr-auto">
            <h1 className="text-xl font-bold">{title}</h1>
            <p className="text-sm text-slate-500">{doc ? `${doc.DocumentNo}, ${doc.HSEStatus?.identifier || fkId(doc.HSEStatus)}` : 'Dokumen baru'}</p>
          </div>
          <select aria-label={`Buka ${title}`} className={`${inputCls} max-w-56`} value={id || ''} onChange={(e) => { setMessage(null); navigate(e.target.value ? `${path}/${e.target.value}` : path); }}>
            <option value="">Dokumen baru</option>
            {(options.docs || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className={btn} disabled={busy || !(open || linesOpen)} onClick={() => run(false)}>Simpan</button>
          <button className={`${btn} bg-slate-900 text-white`} disabled={busy || !doc || !open} onClick={() => run(true)}>Ajukan</button>
        </div>

        {message && <div role="alert" className={`permit-alert rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</div>}

        <section className="permit-form grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
          {fields.filter((f) => !f[5] || f[5](header)).map((f) => (
            <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open} onChange={(v) => change(f[0], v)} />
          ))}
        </section>

        {lines && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Detail bahaya ({rows.length})</h2>
              <button className={btn} disabled={!linesOpen || busy} onClick={addRow}>Tambah bahaya</button>
            </div>
            {!rows.length && <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">{doc ? 'Belum ada detail bahaya.' : 'Simpan header dulu, lalu tambahkan bahaya.'}</p>}
            {rows.map((row) => (
              <div key={row.key} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
                {lines.fields.map((f) => (
                  <Field key={f[0]} field={f} values={row} options={options} value={row[f[0]]} disabled={!linesOpen} onChange={(v) => editRow(row.key, f[0], v)} />
                ))}
                <div className="flex items-end justify-between gap-2 text-sm">
                  <span>{row.risk && !row.dirty ? `Risiko ${row.risk[0]}, residual ${row.risk[1]}` : 'Risiko dihitung saat disimpan'}</span>
                  {linesOpen && <button className="text-rose-600" onClick={() => dropRow(row)}>Hapus</button>}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
