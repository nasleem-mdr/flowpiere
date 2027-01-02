import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { idempiereApi } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { fetchAll, save } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';
import { read, today, inputCls } from '@/features/management/shared/utils/formUtils';
import Field from './Field';
import DetailTab from './DetailTab';
import IconAction from './IconAction';
import CopyPlans from './CopyPlans';
import CopyTools from './CopyTools';
import RecordNav from '@/features/management/shared/components/RecordNav';
import useFillHeight from '@/shared/hooks/useFillHeight';
import { useOrgInfo } from '@/shared/hooks/useOrgInfo';
import { generateWorkPlanPDF, generateSurveyPDF } from '../utils/generateProcurePDF';
import { btn, dark, body } from './common';
import { DOCS, loadOptions, runProcess } from '../procureForms';
import '@/css/PermitContainer.css';
import '@/css/Procure.css';
import ConfirmModal from '@/features/master/product/components/ConfirmModal';

function Sheet({ kind }) {
  const { title, table, path, fields, tabs } = DOCS[kind];
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(() => ({ DateDoc: today(), DateSurvey: today(), DateFrom: today(), DateTo: today(), PriorityRule: '5', AD_User_ID: getLoginInfo().userId, M_Warehouse_ID: getLoginInfo().warehouseId || '' }));
  const [options, setOptions] = useState({});
  const [docs, setDocs] = useState([]);
  const [tabIndex, setTabIndex] = useState(0);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [pending, setPending] = useState(null); // doc-action yang menunggu konfirmasi
  const fail = (e) => setMessage({ error: true, text: e.message });
  const [printing, setPrinting] = useState(false);
  const { orgInfo, loading: orgLoading } = useOrgInfo(doc ? fkId(doc.AD_Org_ID) : undefined);
  const print = async () => {
    setPrinting(true); setMessage(null);
    try { await (kind === 'plan' ? generateWorkPlanPDF : generateSurveyPDF)(doc.id, orgInfo); } catch (e) { fail(e); } finally { setPrinting(false); }
  };
  const status = doc ? fkId(doc.DocStatus) : 'DR';
  const open = ['DR', 'NA', 'IN'].includes(status);

  useEffect(() => { loadOptions().then((x) => setOptions((o) => ({ ...o, ...x }))).catch(fail); }, []);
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
    try { setMessage({ text: await work() }); return true; } catch (e) { fail(e); return false; } finally { setVersion((v) => v + 1); setBusy(false); }
  };
  const saveHeader = () => act(async () => {
    const data = body(fields, header);
    if (!id) data.AD_Org_ID = getLoginInfo().orgId;
    const saved = await save(table, id, data);
    if (!id) navigate(`${path}/${saved.id}`);
    return `${title} disimpan`;
  });
  const action = (code, label) => (
    <button type="button" className={btn} style={dark} disabled={busy} onClick={() => setPending({ code, label })}>{label}</button>
  );
  const runAction = () => {
    const { code, label } = pending;
    setPending(null); // ditutup dulu supaya tidak bisa diklik dua kali
    act(async () => { await save(table, id, { 'doc-action': code }); return `${label} diproses`; });
  };
  const tab = tabs[tabIndex];
  // Tombol di baris tab mengikuti tab yang sedang dibuka
  let tabActions = null;
  if (doc && tab.table === 'nsp_surveyroute') {
    tabActions = <button type="button" className={btn} disabled={busy} onClick={() => act(() => runProcess('nsp_createroute', table, doc.id))}>Buat Jalur</button>;
  } else if (doc && open && tab.table === 'nsp_surveyline') {
    tabActions = <CopyPlans surveyId={doc.id} act={act} busy={busy} />;
  } else if (doc && open && tab.type === 'EQ') {
    tabActions = <CopyTools planId={doc.id} scopes={options.scopes} act={act} busy={busy} />;
  }
  const [pageRef, pageHeight] = useFillHeight();

  return (
    <div ref={pageRef} className="permit-page proc-page bg-slate-50 text-neutral-900" style={{ height: pageHeight }}>
      <div className="permit-wrap">
        <div className="permit-toolbar">
          <div className="permit-title">
            <h1 className="font-bold uppercase">{title}</h1>
            <p>{doc ? `${doc.DocumentNo} / ${doc.DocStatus?.identifier || status}` : 'Dokumen baru'}</p>
          </div>
          <RecordNav ids={docs.map((d) => d.id)} current={id} disabled={busy} onOpen={(docId) => navigate(`${path}/${docId}`)}>
            <select aria-label={`Buka ${title}`} className={inputCls} value={id || ''} onChange={(e) => navigate(e.target.value ? `${path}/${e.target.value}` : path)}>
              <option value="">Dokumen baru</option>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.DocumentNo} {d.Description}</option>)}
            </select>
          </RecordNav>
          <IconAction action="save" label="Simpan dokumen" disabled={busy || !open} onClick={saveHeader} />
          {doc && open && action('CO', 'Complete')}
          {status === 'CO' && action('RE', 'Reactivate')}
          {kind === 'plan' && status === 'CO' && action('CL', 'Close')}
          {kind === 'survey' && status === 'CO' && <button type="button" className={btn} style={dark} disabled={busy} onClick={() => act(() => runProcess('nsp_generaterequisition', table, doc.id))}>Generate FPB</button>}
          {doc && <IconAction action="print" label={`Cetak PDF ${title}`} disabled={busy || printing || orgLoading} onClick={print} />}
        </div>
        {message && <p role="alert" className={`permit-alert rounded ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</p>}
        <section className="permit-form border border-slate-300 bg-white">
          {fields.map((f) => <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open || (id && f[0] === 'C_DocType_ID')} onChange={(v) => setHeader((s) => ({ ...s, [f[0]]: v }))} />)}
        </section>
        {doc && (
          <section className="permit-detail border border-slate-300 bg-white">
            <DetailTab key={tab.label} actions={tabActions} tab={{ ...tab, parent: `${kind === 'plan' ? 'NSP_WorkPlan' : 'NSP_Survey'}_ID` }}
              tabs={tabs} tabIndex={tabIndex} onTab={setTabIndex} parentId={doc.id} doc={doc} options={options} act={act} busy={busy} version={version} />
          </section>
        )}
      </div>
      <ConfirmModal isOpen={!!pending} title={`${pending?.label} ${title}`} message={`${pending?.label} dokumen ${doc?.DocumentNo}?`}
        confirmLabel={pending?.label} onConfirm={runAction} onCancel={() => setPending(null)} />
    </div>
  );
}

// key: pindah dokumen harus mengosongkan seluruh isian
export default function ProcureDocPage({ kind }) {
  const { id } = useParams();
  return <Sheet key={`${kind}-${id || 'new'}`} kind={kind} />;
}
