import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { idempiereApi } from '@/api/idempiereApi';
import { toApi, fromApi, save } from '@/shared/api/recordApi';
import { getPermit } from '../api/permitApi';
import { fkId } from '@/api/idempiereApi';
import { HEADER, LOOKUPS, AFTER_SUBMIT } from '../utils/permitFields';
import usePermitOptions from './usePermitOptions';
import usePermitRows from './usePermitRows';
import { option, withCurrent } from '../utils/hseUtils';

const newHeader = () => ({ DateDoc: new Date().toLocaleDateString('en-CA'), PermitType: 'HW', Requester_ID: getLoginInfo().userId ?? '' });

export default function usePermitDocument() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(newHeader);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [filling, setFilling] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const fillSeq = useRef(0); // abaikan respons auto fill yang sudah basi
  const cancelFill = useCallback(() => { fillSeq.current += 1; setFilling(false); }, []);
  const fail = useCallback((e) => setMessage({ error: true, text: e.message }), []);
  const options = usePermitOptions(id, fail);
  const { rows, loadRows, saveRows, patchRow, addRow, dropRow } = usePermitRows();

  const status = doc ? fkId(doc.HSEStatus) : 'DR';
  const docStatus = doc ? fkId(doc.DocStatus) : 'DR';
  const headerOpen = ['DR', 'NA', 'IN'].includes(docStatus);
  const closureOpen = headerOpen || status !== 'CL';

  const load = useCallback(async () => {
    cancelFill();
    setShowMissing(false);
    if (!id) { setDoc(null); setHeader(newHeader()); await loadRows(); return; }
    const d = await getPermit(id);
    setDoc(d);
    const value = ([f, , t]) => t === 'check' ? d[f] === true || d[f] === 'Y' : t === 'select' ? fkId(d[f]) ?? '' : fromApi(d[f], t === 'area' ? 'text' : t);
    setHeader({ ...Object.fromEntries(HEADER.map((f) => [f[0], value(f)])), Requester_ID: fkId(d.Requester_ID) ?? '' });
    await loadRows(id);
  }, [id, loadRows, cancelFill]);

  useEffect(() => { load().catch(fail); }, [load, fail]);

  // Seperti callout iDempiere: ambil Business Partner, uraian, dan lokasi dari Work Reference, bila ada
  async function fillFromWorkReference(refId) {
    cancelFill();
    if (!refId) return;
    const seq = fillSeq.current;
    setFilling(true);
    try {
      const r = await idempiereApi(`/models/hse_workreference/${refId}?$select=C_BPartner_ID,Description,WorkLocation`);
      if (seq !== fillSeq.current) return;
      const partner = fkId(r.C_BPartner_ID);
      const text = String(r.Description || '').trim();
      const location = String(r.WorkLocation || '').trim();
      setHeader((h) => (String(h.HSE_WorkReference_ID) !== String(refId) ? h : { ...h, ...(partner && { C_BPartner_ID: partner }), ...(text && { Description: text }), ...(location && { WorkLocation: location }) }));
    } catch (e) {
      if (seq === fillSeq.current) fail(e);
    } finally {
      if (seq === fillSeq.current) setFilling(false);
    }
  }

  const findJsa = (jsaId) => options.jsaList.find((j) => String(j.id) === String(jsaId));
  const refOf = (jsa) => fkId(jsa?.HSE_WorkReference_ID) ?? '';

  // Sama dengan PermitJsaCallout: isi Work Reference bila kosong, lalu lengkapi lokasi dan uraian yang masih kosong
  async function pickJsa(value) {
    const jsa = findJsa(value);
    const ref = !header.HSE_WorkReference_ID && refOf(jsa);
    setHeader((h) => ({ ...h, HSE_JSA_ID: value, ...(ref && { HSE_WorkReference_ID: ref }) }));
    if (!jsa) return;
    if (ref) await fillFromWorkReference(ref);
    setHeader((h) => (String(h.HSE_JSA_ID) !== String(value) ? h : { ...h,
      WorkLocation: h.WorkLocation || jsa.WorkLocation || '', Description: h.Description || jsa.Description || '' }));
  }

  const change = (field, value) => {
    if (field === 'HSE_JSA_ID') { pickJsa(value); return; }
    const isRef = field === 'HSE_WorkReference_ID';
    // Lepaskan JSA milik Work Reference lain
    setHeader((h) => ({ ...h, [field]: value,
      ...(isRef && h.HSE_JSA_ID && String(refOf(findJsa(h.HSE_JSA_ID))) !== String(value) && { HSE_JSA_ID: '' }) }));
    if (isRef) fillFromWorkReference(value);
  };

  const jsas = withCurrent(options.jsaList
    .filter((j) => !header.HSE_WorkReference_ID || String(refOf(j)) === String(header.HSE_WorkReference_ID))
    .map(option), header.HSE_JSA_ID, doc?.HSE_JSA_ID?.identifier);

  function headerBody() {
    const body = {};
    for (const [f, , t] of HEADER) {
      if (f === 'IsApproved') continue; // diisi workflow
      body[f] = t === 'check' ? !!header[f] : toApi(header[f] ?? '', t === 'area' ? 'text' : t);
    }
    // REST menolak null pada field lookup: lewati bila memang kosong, kirim -1 untuk mengosongkan
    for (const f of LOOKUPS) {
      body[f] = Number(header[f]) || -1;
      if (body[f] === -1 && fkId(doc?.[f]) == null) delete body[f];
    }
    return body;
  }

  async function persist() {
    let permitId = doc?.id;
    // Ganti JSA / Jenis Permit: server menyusun ulang checklist dan menghapus item lama,
    // jadi centang dan catatan disimpan lebih dulu (item berteks sama tetap dipertahankan server)
    const resync = !!doc && headerOpen && (String(fkId(doc.HSE_JSA_ID) ?? '') !== String(header.HSE_JSA_ID ?? '')
      || fkId(doc.PermitType) !== header.PermitType);
    if (headerOpen) {
      const missing = HEADER.filter(([f, , , req]) => req && !header[f]).map(([, label]) => label);
      if (missing.length) {
        setShowMissing(true);
        throw Object.assign(new Error(`Lengkapi dulu: ${missing.join(', ')}`), { validation: true });
      }
      if (resync) await saveRows(permitId, status, fkId(doc.AD_Org_ID), (tab) => tab === 'checklist');
      const body = headerBody();
      if (!permitId) body.AD_Org_ID = getLoginInfo().orgId;
      permitId = (await save('hse_permit', permitId, body)).id;
    } else if (closureOpen) {
      await save('hse_permit', permitId, { IsWorkAreaChecked: !!header[AFTER_SUBMIT[0]], ClosureNote: toApi(header.ClosureNote ?? '', 'text') });
    }
    // Dokumen baru belum punya baris; checklist & equipment dibuat server dari template
    if (doc) await saveRows(permitId, status, fkId(doc.AD_Org_ID), (tab) => !resync || tab !== 'checklist');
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
      // Kecuali validasi form: belum ada yang terkirim, isian dan penanda merah dipertahankan
      if (doc && !e.validation) await load().catch(() => {});
    } finally { setBusy(false); }
  }

  // Aksi setelah approval: simpan dulu isian closure & monitoring, baru ubah status
  async function act(work, success) {
    setBusy(true); setMessage(null);
    let saved = false;
    try {
      await persist();
      saved = true;
      await work();
      setMessage({ text: success });
      await load();
    } catch (e) {
      fail(e);
      // Bila simpan awal gagal, jangan timpa isian user
      if (saved) await load().catch(() => {});
    } finally { setBusy(false); }
  }

  // Permit aktif sudah Processed, jadi HSEStatus diubah lewat proses HSE_Permit_Status, bukan PUT
  async function setStatus(to, note) {
    const result = await idempiereApi('/processes/hse_permit_status', {
      method: 'POST',
      body: JSON.stringify({ 'record-id': doc.id, 'model-name': 'hse_permit', ToStatus: to, ...(note && { StatusNote: note }) }),
    });
    if (result?.isError) throw new Error(result.summary || 'Status gagal diubah');
  }

  const changeStatus = (to, note) => act(() => setStatus(to, note), 'Status permit diubah.');

  // Server hanya menerima Close dari Closure Review
  const closePermit = () => act(async () => {
    if (status !== 'CR') await setStatus('CR');
    await save('hse_permit', doc.id, { 'doc-action': 'CL' });
  }, 'Permit ditutup.');

  const showError = (text) => setMessage({ error: true, text });

  const openDoc = (value) => { setMessage(null); navigate(value ? `/permit/${value}` : '/permit'); };

  return { id, doc, header, options: { ...options, jsas }, busy: busy || filling, message, status, headerOpen, closureOpen, showMissing, rows, change, openDoc, run, changeStatus, closePermit, showError, patchRow, addRow, dropRow };
}
