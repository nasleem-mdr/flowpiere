import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { idempiereApi } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { fetchAll, save, remove } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';
import { read, write, today, inputCls } from '@/features/management/shared/utils/formUtils';
import Field from './Field';
import SheetHeader from '@/features/management/shared/components/SheetHeader';
import { DOCS, loadOptions, runProcess } from '../procureForms';
import '@/css/PermitContainer.css';

const btn = 'rounded-lg px-5 py-2 text-sm uppercase disabled:opacity-40';
const dark = { background: '#171717', color: '#fff' };
const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';
const body = (fields, values) => Object.fromEntries(Object.entries(write(fields, values)).filter(([, v]) => v !== null));

function Row({ tab, row, parentId, doc, options, act, busy }) {
  const status = fkId(doc.DocStatus);
  const draft = ['DR', 'NA', 'IN'].includes(status) && !row?.M_RequisitionLine_ID;
  const evaluating = status === 'CO' && tab.after;
  const can = (f) => tab.always || draft || (evaluating && row && tab.after.includes(f));
  const [values, setValues] = useState(() => (row ? read(tab.fields, row) : { VisitStatus: 'PL' }));
  const [showChild, setShowChild] = useState(false);
  const submit = () => act(async () => {
    const data = body(tab.fields.filter(([f]) => can(f)), values);
    if (!row) Object.assign(data, { [tab.parent]: parentId, AD_Org_ID: fkId(doc.AD_Org_ID) });
    await save(tab.table, row?.id, data);
    if (!row) setValues({ VisitStatus: 'PL' });
    return `${tab.label} disimpan`;
  });
  return (
    <div className="rounded-lg border border-cyan-300 p-3">
      {tab.info && row && <p className="mb-2 text-sm">{tab.info.map((f) => row[f]?.identifier ?? (f === 'IsNeedSurvey' ? (row[f] ? 'Wajib survey' : '') : row[f])).filter(Boolean).join(' · ')}</p>}
      <div className={grid}>
        {tab.fields.map((f) => <Field key={f[0]} field={f} values={values} options={options} value={values[f[0]]} disabled={!can(f[0])} onChange={(v) => setValues((s) => ({ ...s, [f[0]]: v }))} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btn} style={dark} disabled={busy || !(draft || tab.always || (evaluating && row))} onClick={submit}>{row ? 'Simpan' : 'Tambah'}</button>
        {row && draft && <button type="button" className={`${btn} border`} disabled={busy} onClick={() => window.confirm('Hapus baris ini?') && act(async () => { await remove(tab.table, row.id); return 'Dihapus'; })}>Hapus</button>}
        {row && tab.confirm && draft && <button type="button" className={`${btn} border`} disabled={busy} onClick={() => act(() => runProcess('nsp_confirmitem', tab.table, row.id))}>Konfirmasi Item</button>}
        {row && tab.child && <button type="button" className={`${btn} border`} onClick={() => setShowChild((s) => !s)}>{tab.child.label}</button>}
      </div>
      {showChild && <Rows tab={tab.child} parentId={row.id} doc={doc} options={options} act={act} busy={busy} version={row} />}
    </div>
  );
}

function Rows({ tab, parentId, doc, options, act, busy, version }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchAll(tab.table, `$filter=${tab.parent} eq ${parentId}&$orderby=${tab.table}_ID`).then(setRows).catch((e) => setError(e.message));
  }, [tab, parentId, version]);
  return (
    <div className="mt-3 space-y-3">
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {rows.map((r) => <Row key={`${r.id}-${r.Updated}`} tab={tab} row={r} parentId={parentId} doc={doc} options={options} act={act} busy={busy} />)}
      {!tab.noAdd && ['DR', 'NA', 'IN'].includes(fkId(doc.DocStatus)) && <Row tab={tab} parentId={parentId} doc={doc} options={options} act={act} busy={busy} />}
    </div>
  );
}

// Pilih beberapa Rencana Kerja Completed menurut rentang tanggal dokumen
function CopyPlans({ surveyId, act, busy }) {
  const [from, setFrom] = useState(`${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today());
  const [plans, setPlans] = useState([]);
  const [picked, setPicked] = useState([]);
  useEffect(() => {
    setPicked([]);
    fetchAll('nsp_workplan', `$filter=DocStatus eq 'CO' and DateDoc ge '${from}' and DateDoc le '${to}'&$orderby=DateDoc`)
      .then(setPlans).catch(() => setPlans([]));
  }, [from, to]);
  return (
    <div className="space-y-2 rounded-lg border border-cyan-300 p-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <input type="date" aria-label="Dari" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="Sampai" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {plans.map((p) => (
        <label key={p.id} className="flex gap-2">
          <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
          {p.DocumentNo} · {p.DateDoc?.slice(0, 10)} · {p.Description}
        </label>
      ))}
      <button type="button" className={btn} style={dark} disabled={busy || !picked.length} onClick={() => act(() => runProcess('nsp_copyfromworkplan', 'nsp_survey', surveyId, {
        NSP_DateFrom: `${from}T00:00:00Z`, NSP_DateTo: `${to}T00:00:00Z`, NSP_WorkPlan_ID: picked.join(',') }))}>Ambil dari Rencana Kerja</button>
    </div>
  );
}

function Sheet({ kind }) {
  const { title, table, path, fields, tabs } = DOCS[kind];
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(() => ({ DateDoc: today(), DateSurvey: today(), DateFrom: today(), DateTo: today(), PriorityRule: '5', AD_User_ID: getLoginInfo().userId }));
  const [options, setOptions] = useState({});
  const [docs, setDocs] = useState([]);
  const [tabIndex, setTabIndex] = useState(0);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const fail = (e) => setMessage({ error: true, text: e.message });
  const status = doc ? fkId(doc.DocStatus) : 'DR';
  const open = ['DR', 'NA', 'IN'].includes(status);

  useEffect(() => { loadOptions().then(setOptions).catch(fail); }, []);
  const load = useCallback(async () => {
    setDocs(await fetchAll(table, '$orderby=DateDoc desc'));
    if (!id) return;
    const d = await idempiereApi(`/models/${table}/${id}`);
    setDoc(d);
    setHeader(read(fields, d));
    if (kind === 'plan') {
      const scopes = await fetchAll('nsp_workplanscope', `$filter=NSP_WorkPlan_ID eq ${id}`);
      setOptions((o) => ({ ...o, scopes: scopes.map((s) => [s.id, s.NSP_ScopeName]) }));
    }
  }, [id, table, fields, kind]);
  useEffect(() => { load().catch(fail); }, [load, version]);

  const act = async (work) => {
    setBusy(true); setMessage(null);
    try { setMessage({ text: await work() }); } catch (e) { fail(e); } finally { setVersion((v) => v + 1); setBusy(false); }
  };
  const saveHeader = () => act(async () => {
    const data = body(fields, header);
    if (!id) data.AD_Org_ID = getLoginInfo().orgId;
    const saved = await save(table, id, data);
    if (!id) navigate(`${path}/${saved.id}`);
    return `${title} disimpan`;
  });
  const action = (code, label) => (
    <button type="button" className={btn} style={dark} disabled={busy} onClick={() => window.confirm(`${label} dokumen ini?`) && act(async () => { await save(table, id, { 'doc-action': code }); return `${label} diproses`; })}>{label}</button>
  );
  const tab = tabs[tabIndex];

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-2 text-neutral-900 sm:p-6" style={{ maxHeight: '100dvh' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <SheetHeader title={title} text={doc ? `${doc.DocumentNo} / ${doc.DocStatus?.identifier || status}` : 'Dokumen baru'} />
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap gap-2">
            <select aria-label={`Buka ${title}`} className={inputCls} value={id || ''} onChange={(e) => navigate(e.target.value ? `${path}/${e.target.value}` : path)}>
              <option value="">Dokumen baru</option>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.DocumentNo} {d.Description}</option>)}
            </select>
            <button type="button" className={btn} style={dark} disabled={busy || !open} onClick={saveHeader}>Simpan</button>
            {doc && open && action('CO', 'Complete')}
            {status === 'CO' && action('RE', 'Reactivate')}
            {kind === 'survey' && doc && <button type="button" className={`${btn} border`} disabled={busy} onClick={() => act(() => runProcess('nsp_createroute', table, doc.id))}>Buat Jalur</button>}
            {kind === 'survey' && status === 'CO' && <button type="button" className={btn} style={dark} disabled={busy} onClick={() => act(() => runProcess('nsp_generaterequisition', table, doc.id))}>Generate FPB</button>}
          </div>
          {message && <p role="alert" className={`rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</p>}
          <div className={grid}>
            {fields.map((f) => <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open || (id && f[0] === 'C_DocType_ID')} onChange={(v) => setHeader((s) => ({ ...s, [f[0]]: v }))} />)}
          </div>
          {doc && (
            <>
              {kind === 'survey' && open && <CopyPlans surveyId={doc.id} act={act} busy={busy} />}
              <div className="flex gap-2 border-b-2 border-cyan-300">
                {tabs.map((t, i) => <button type="button" key={t.table} className={`px-4 py-2 text-sm uppercase ${i === tabIndex ? 'font-bold' : ''}`} onClick={() => setTabIndex(i)}>{t.label}</button>)}
              </div>
              <Rows key={tab.table} tab={{ ...tab, parent: `${kind === 'plan' ? 'NSP_WorkPlan' : 'NSP_Survey'}_ID` }} parentId={doc.id} doc={doc} options={options} act={act} busy={busy} version={version} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// key: pindah dokumen harus mengosongkan seluruh isian
export default function ProcureDocPage({ kind }) {
  const { id } = useParams();
  return <Sheet key={`${kind}-${id || 'new'}`} kind={kind} />;
}
