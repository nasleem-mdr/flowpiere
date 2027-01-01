import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { idempiereApi } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { fetchAll, save, remove, toApi, fromApi } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';
import { latest, activeList } from '../api/hseApi';
import { now, missing } from '../utils/hseUtils';
import { read, write } from '@/features/management/shared/utils/formUtils';
import { HEADER, FLAGS, TABS, OPTIONS } from '../utils/incidentFields';

const emptyRows = () => Object.fromEntries(Object.keys(TABS).map((k) => [k, []]));
const newHeader = () => ({ EventDate: now() });
const toRow = (r) => ({ key: r.id, id: r.id, fromPermit: r.IsFromPermit === true || r.IsFromPermit === 'Y',
  ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v?.identifier !== undefined ? (k === 'CreatedBy' || k.endsWith('Status') ? v.identifier : v.id) : v])) });

export default function useIncidentDocument() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(newHeader);
  const [rows, setRows] = useState(emptyRows);
  const [deleted, setDeleted] = useState([]);
  const [options, setOptions] = useState(OPTIONS);
  const [labels, setLabels] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [dirty, setDirty] = useState(false); // ada isian belum disimpan
  const fail = (e) => setMessage({ error: true, text: e.message });

  const status = fkId(doc?.HSEStatus) || 'RP';
  const docStatus = fkId(doc?.DocStatus) || 'DR';
  const open = ['DR', 'NA', 'IN'].includes(docStatus) && status !== 'CL';

  const load = useCallback(async () => {
    setDeleted([]);
    setDirty(false);
    if (!id) { setDoc(null); setHeader(newHeader()); setRows(emptyRows()); setLabels({}); return; }
    const d = await idempiereApi(`/models/hse_incident/${id}`);
    const lists = await Promise.all(Object.entries(TABS).map(async ([key, t]) => {
      const filter = key === 'history' ? `Record_ID eq ${id} and DocumentNo eq '${d.DocumentNo}'` : `HSE_Incident_ID eq ${id} and IsActive eq true`;
      return [key, (await fetchAll(t.table, `$filter=${filter}&$orderby=${t.order}`)).map(toRow)];
    }));
    setDoc(d);
    setHeader({ ...read(HEADER, d), ...Object.fromEntries(FLAGS.map(([f]) => [f, fromApi(d[f], 'check')])) });
    setLabels(Object.fromEntries(Object.entries(d).filter(([, v]) => v?.identifier).map(([k, v]) => [k, v.identifier])));
    setRows(Object.fromEntries(lists));
  }, [id]);

  useEffect(() => { load().catch(fail); }, [load]);
  useEffect(() => {
    const put = (name, promise) => promise.then((list) => setOptions((o) => ({ ...o, [name]: list }))).catch(fail);
    put('docs', latest('hse_incident'));
    put('permits', latest('hse_permit', "DocStatus eq 'CO' or DocStatus eq 'CL'"));
    put('refs', latest('hse_workreference'));
    put('users', activeList('ad_user'));
  }, [id]);

  // Sama dengan IncidentPermitCallout: Work Reference, HIRA, JSA mengikuti PTW
  async function pickPermit(value) {
    setHeader((h) => ({ ...h, HSE_Permit_ID: value }));
    setLabels(({ HSE_HIRA_ID, HSE_JSA_ID, ...rest }) => rest);
    if (!value) return;
    try {
      const p = await idempiereApi(`/models/hse_permit/${value}`);
      setLabels((l) => ({ ...l, HSE_WorkReference_ID: p.HSE_WorkReference_ID?.identifier,
        HSE_HIRA_ID: p.HSE_HIRA_ID?.identifier, HSE_JSA_ID: p.HSE_JSA_ID?.identifier }));
      setHeader((h) => (h.HSE_Permit_ID !== value ? h : { ...h, HSE_WorkReference_ID: fkId(p.HSE_WorkReference_ID) ?? '',
        WorkLocation: h.WorkLocation || p.WorkLocation || '' }));
    } catch (e) { fail(e); }
  }
  const change = (f, v) => {
    setDirty(true);
    if (f === 'HSE_Permit_ID') pickPermit(v);
    else setHeader((h) => ({ ...h, [f]: v }));
  };
  const editRow = (tab, key, f, v) => { setDirty(true); setRows((s) => ({ ...s, [tab]: s[tab].map((r) => (r.key === key ? { ...r, [f]: v, dirty: true } : r)) })); };
  const addRow = (tab) => { setDirty(true); setRows((s) => ({ ...s, [tab]: [...s[tab], { key: `new-${Date.now()}`, dirty: true, ...(tab === 'person' && { PersonRole: 'VI' }) }] })); };
  const dropRow = (tab, row) => {
    setDirty(true);
    if (row.id) setDeleted((d) => [...d, { tab, id: row.id }]);
    setRows((s) => ({ ...s, [tab]: s[tab].filter((r) => r.key !== row.key) }));
  };

  async function persist() {
    const empty = missing(HEADER, header);
    if (empty.length) throw new Error(`Lengkapi dulu: ${empty.join(', ')}`);
    const body = write(HEADER, header);
    FLAGS.forEach(([f]) => { body[f] = !!header[f]; });
    if (header.HSE_Permit_ID) delete body.HSE_WorkReference_ID; // diisi server dari PTW
    for (const f of ['HSE_Permit_ID', 'HSE_WorkReference_ID']) {
      if (body[f] !== null) continue;
      if (doc && fkId(doc[f]) != null) body[f] = -1; else delete body[f];
    }
    if (!doc) Object.assign(body, { AD_Org_ID: getLoginInfo().orgId });
    if (!doc) Object.keys(body).forEach((k) => body[k] === null && delete body[k]);
    const docId = (await save('hse_incident', doc?.id, body)).id;
    // PTW diganti: server menghapus dan membuat ulang salinan, jadi editan salinan lama dibuang
    const replaced = !!doc && String(fkId(doc.HSE_Permit_ID) ?? '') !== String(header.HSE_Permit_ID ?? '');
    const stale = (tab, r) => replaced && r?.id && (!TABS[tab].manual || r.fromPermit);
    for (const d of deleted) await remove(TABS[d.tab].table, d.id); // hanya baris manual
    setDeleted([]);
    for (const [tab, t] of Object.entries(TABS)) {
      if (t.readOnly) continue;
      for (const row of rows[tab].filter((r) => r.dirty && !stale(tab, r))) {
        const line = {};
        for (const [f, , type] of t.cols) {
          if (type === 'ro' || (row.fromPermit && f === 'Name')) continue;
          line[f] = type === 'check' ? !!row[f] : toApi(row[f], type);
        }
        if (!row.id) Object.assign(line, { HSE_Incident_ID: docId, AD_Org_ID: getLoginInfo().orgId });
        if (!row.id) Object.keys(line).forEach((k) => line[k] === null && delete line[k]);
        const saved = await save(t.table, row.id, line);
        setRows((s) => ({ ...s, [tab]: s[tab].map((r) => (r.key === row.key ? { ...r, id: saved.id, dirty: false } : r)) }));
      }
    }
    return docId;
  }

  async function process(name, recordId, params) {
    const res = await idempiereApi(`/processes/${name}`, { method: 'POST',
      body: JSON.stringify({ 'record-id': recordId, 'model-name': 'hse_incident', ...params }) });
    if (res?.isError) throw new Error(res.summary || 'Proses gagal');
    return res?.summary;
  }

  // Selalu simpan dulu, lalu jalankan aksi lanjutan
  async function run(action, done = 'Incident disimpan.') {
    setBusy(true); setMessage(null);
    let docId;
    try {
      docId = open ? await persist() : doc.id;
      const summary = action && (await action(docId));
      setMessage({ text: summary || done });
      if (String(docId) === id) await load();
    } catch (e) {
      fail(e);
    } finally {
      if (docId && String(docId) !== id) navigate(`/hse/incident/${docId}`);
      setBusy(false);
    }
  }

  return { id, doc, header, rows, options, labels, busy, message, status, docStatus, open,
    change, editRow, addRow, dropRow,
    openDoc: (v) => {
      if (dirty && !window.confirm('Perubahan belum disimpan. Pindah halaman?')) return;
      setMessage(null); navigate(v ? `/hse/incident/${v}` : '/hse/incident');
    },
    save: () => run(),
    changeStatus: (to, note) => run((docId) => process('hse_incident_status', docId, { ToStatus: to, StatusNote: note }), 'Status diubah.'),
    loadPermit: () => run((docId) => process('hse_loadpermitdata', docId)),
    createCapa: () => run((docId) => process('hse_createcapa', docId), 'CAPA dibuat.'),
    submit: () => run(async (docId) => { await save('hse_incident', docId, { 'doc-action': docStatus === 'NA' ? 'PR' : 'CO' }); }, 'Penutupan diajukan.') };
}
