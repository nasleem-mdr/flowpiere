import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { idempiereApi } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { fetchAll, save, remove } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';
import { FORMS } from '../hseForms';
import { today, read, write } from '@/features/management/shared/utils/formUtils';
import { now, SOURCES, missing, fixedResidual } from '../utils/hseUtils';
import useHseOptions from './useHseOptions';

export default function useHseDocument(kind) {
  const { title, table, path, defaults, fields, lines } = FORMS[kind];
  const { id } = useParams();
  const navigate = useNavigate();
  const newHeader = useCallback(() => ({ ...defaults, DateDoc: today(), ...(kind === 'seo' && { EventDate: now() }) }), [defaults, kind]);
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(newHeader);
  const [rows, setRows] = useState([]);
  const [deleted, setDeleted] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [filling, setFilling] = useState(false);
  const [labels, setLabels] = useState({});
  const fillSeq = useRef(0); // abaikan respons auto fill yang sudah basi
  const cancelFill = () => { fillSeq.current += 1; setFilling(false); };

  const fail = (e) => setMessage({ error: true, text: e.message });
  const docStatus = doc ? fkId(doc.DocStatus) : 'DR';
  const open = ['DR', 'NA', 'IN'].includes(docStatus);
  const linesOpen = !!doc && fkId(doc.HSEStatus) === 'DR';

  const load = useCallback(async () => {
    setDeleted([]);
    cancelFill();
    setLabels({});
    if (!id) { setDoc(null); setHeader(newHeader()); setRows([]); return; }
    const d = await idempiereApi(`/models/${table}/${id}`);
    const children = lines ? await fetchAll(lines.table, `$filter=${lines.parent} eq ${id}&$orderby=SeqNo`) : [];
    setDoc(d);
    setHeader(read(fields, d));
    setLabels(Object.fromEntries(Object.entries(d).filter(([, v]) => v?.identifier).map(([k, v]) => [k, v.identifier])));
    setRows(children.map((r) => ({ ...read(lines.fields, r), key: r.id, id: r.id,
      acceptable: r.IsResidualAcceptable === true || r.IsResidualAcceptable === 'Y',
      had: Object.fromEntries(lines.fields.filter((f) => f[2] === 'ref' || f[2] === 'select').map(([f]) => [f, fkId(r[f]) != null])),
      risk: [r.InitialRisk, r.ResidualRisk].map((x) => x?.identifier || x || '-') })));
  }, [id, table, fields, lines, newHeader]);

  useEffect(() => { load().catch(fail); }, [load]);

  const source = header.SourceType;
  const options = useHseOptions({ kind, id, table, fields, source, onError: fail });

  // Seperti WorkSourceCallout: isi Business Partner dan uraian dari dokumen yang dipilih
  async function fillFromSource(column, sourceId) {
    cancelFill();
    if (!sourceId) return;
    const seq = fillSeq.current;
    const [sourceTable, textColumn] = SOURCES[column];
    setFilling(true);
    try {
      const r = await idempiereApi(`/models/${sourceTable}/${sourceId}?$select=C_BPartner_ID,${textColumn}`);
      if (seq !== fillSeq.current) return;
      const partner = fkId(r.C_BPartner_ID);
      const text = String(r[textColumn] || '').trim().slice(0, 2000);
      if (partner) setLabels((l) => ({ ...l, C_BPartner_ID: r.C_BPartner_ID.identifier }));
      setHeader((h) => ({ ...h, ...(partner && { C_BPartner_ID: partner }), ...(text && { Description: text }) }));
    } catch (e) {
      if (seq === fillSeq.current) fail(e);
    } finally {
      if (seq === fillSeq.current) setFilling(false);
    }
  }

  // Seperti WorkSourceCallout: lokasi dan uraian JSA mengikuti Work Reference
  async function fillFromReference(refId) {
    if (!refId) return;
    try {
      const r = await idempiereApi(`/models/hse_workreference/${refId}?$select=Description,WorkLocation`);
      setHeader((h) => (String(h.HSE_WorkReference_ID) !== String(refId) ? h : { ...h,
        ...(r.Description && { Description: r.Description }), ...(r.WorkLocation && { WorkLocation: r.WorkLocation }) }));
    } catch (e) {
      fail(e);
    }
  }

  const change = (f, v) => {
    // Ganti sumber = kosongkan semua referensi lama (SourceTypeCallout)
    if (f === 'SourceType') cancelFill();
    setHeader((h) => ({ ...h, [f]: v, ...(f === 'SourceType' && { C_Order_ID: '', C_Project_ID: '', R_Request_ID: '' }) }));
    if (SOURCES[f]) fillFromSource(f, v);
    if (kind === 'jsa' && f === 'HSE_WorkReference_ID') fillFromReference(v);
  };
  const editRow = (key, f, v) => setRows((s) => s.map((r) => {
    if (r.key !== key) return r;
    const next = { ...r, [f]: v, dirty: true };
    // Residual High tidak sah lagi setelah ada kontrol tambahan: minta pilih ulang
    if (kind === 'jsa' && (f === 'InitialRisk' || f === 'ControlMeasure') && next.ResidualRisk === 'H') next.ResidualRisk = '';
    return next;
  }));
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
    // Ganti Jenis Permit JSA: server menyusun ulang langkah dari template dan membuang baris
    // yang belum diisi, jadi isian baris disimpan lebih dulu
    const linesFirst = kind === 'jsa' && linesOpen && header.PermitType !== (fkId(doc.PermitType) ?? '');
    if (linesFirst) await saveLines(docId);
    if (open) docId = await saveHeader(docId);
    if (linesOpen && !linesFirst) await saveLines(docId);
    return docId;
  }

  async function saveHeader(docId) {
    let body = write(fields, header);
    if (!docId) {
      body = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null));
      body.AD_Org_ID = getLoginInfo().orgId;
    } else {
      // REST menolak null pada field lookup: lewati bila memang kosong, kirim -1 untuk mengosongkan
      for (const [f, , t] of fields) {
        if ((t !== 'ref' && t !== 'select') || body[f] !== null) continue;
        if (fkId(doc[f]) == null) delete body[f];
        else if (t === 'ref') body[f] = -1;
      }
    }
    return (await save(table, docId, body)).id;
  }

  async function saveLines(docId) {
    for (const rowId of deleted) {
      await remove(lines.table, rowId);
      setDeleted((d) => d.filter((x) => x !== rowId));
    }
    for (const row of rows.filter((r) => r.dirty)) {
      const body = write(lines.fields, row);
      // Residual selain pilihan High diisi server
      if (kind === 'jsa' && fixedResidual(row) !== null) delete body.ResidualRisk;
      // REST menolak null pada lookup baris (mis. PIC JSA): lewati, atau -1 untuk mengosongkan
      for (const [f, , t] of lines.fields) {
        if ((t !== 'ref' && t !== 'select') || body[f] !== null) continue;
        if (!row.had?.[f]) delete body[f];
        else if (t === 'ref') body[f] = -1;
      }
      if (!row.id) Object.assign(body, { [lines.parent]: docId, AD_Org_ID: fkId(doc.AD_Org_ID) });
      const saved = await save(lines.table, row.id, body);
      // Tandai tersimpan agar tidak POST ganda bila baris berikutnya gagal
      setRows((s) => s.map((r) => (r.key === row.key ? { ...r, id: saved.id, dirty: false } : r)));
    }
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

  // Work Reference yang sudah Approved hanya bisa ditutup (DocAction CL di org.nsoft.hse)
  const hseStatus = fkId(doc?.HSEStatus);
  const approved = ['workReference', 'hira', 'jsa'].includes(kind) && hseStatus === 'AP';
  const closed = ['workReference', 'jsa'].includes(kind) && hseStatus === 'CL';

  // Proses HSE_ReviseHIRA menyalin header dan detail menjadi Draft baru
  async function reviseDoc() {
    setBusy(true); setMessage(null);
    try {
      const result = await idempiereApi('/processes/hse_revisehira', {
        method: 'POST',
        body: JSON.stringify({ 'record-id': doc.id, 'model-name': table }),
      });
      if (result?.isError) throw new Error(result.summary || 'Revisi gagal dibuat');
      const [revision] = await fetchAll(table, `$filter=PreviousHIRA_ID eq ${doc.id} and IsActive eq true`);
      setMessage({ text: result?.summary || 'Revisi dibuat.' });
      if (revision) navigate(`${path}/${revision.id}`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function closeDoc() {
    setBusy(true); setMessage(null);
    try {
      await save(table, doc.id, { 'doc-action': 'CL' });
      await load();
      setMessage({ text: `${title} ditutup.` });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const openDoc = (value) => { setMessage(null); navigate(value ? `${path}/${value}` : path); };

  return { title, fields, lines, id, doc, header, rows, options, labels, source, busy, filling, message,
    open, linesOpen, approved, closed, change, editRow, addRow, dropRow, openDoc, run, closeDoc, reviseDoc };
}
