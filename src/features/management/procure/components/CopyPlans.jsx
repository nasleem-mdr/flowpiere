import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { TbFileImport } from 'react-icons/tb';
import { fetchAll } from '@/shared/api/recordApi';
import { today, inputCls } from '@/features/management/shared/utils/formUtils';
import { runProcess } from '../procureForms';
import { btn, dark } from './common';
import './CopyPlans.css';

// Pilih beberapa Rencana Kerja Completed menurut rentang tanggal dokumen
function CopyPlansModal({ surveyId, act, busy, onClose }) {
  const [from, setFrom] = useState(`${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today());
  const [search, setSearch] = useState('');
  const [plans, setPlans] = useState([]);
  const [picked, setPicked] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    setPicked([]); setPlans([]); setError('');
    if (!from || !to) { setLoading(false); return undefined; }
    setLoading(true);
    fetchAll('nsp_workplan', `$filter=DocStatus eq 'CO' and DateDoc ge '${from}' and DateDoc le '${to}'&$orderby=DateDoc`)
      .then((r) => !stale && setPlans(r))
      .catch((e) => !stale && setError(e.message))
      .finally(() => !stale && setLoading(false));
    return () => { stale = true; };
  }, [from, to]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const term = search.trim().toLowerCase();
  const shown = plans.filter((p) => `${p.DocumentNo} ${p.Description || ''}`.toLowerCase().includes(term));
  const all = shown.length > 0 && shown.every((p) => picked.includes(p.id));
  const toggle = (id) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleAll = () => setPicked((s) => {
    const ids = shown.map((p) => p.id);
    return all ? s.filter((x) => !ids.includes(x)) : [...new Set([...s, ...ids])];
  });

  const submit = async () => {
    setError('');
    const ok = await act(async () => {
      try {
        return await runProcess('nsp_copyfromworkplan', 'nsp_survey', surveyId, {
          NSP_DateFrom: `${from}T00:00:00Z`, NSP_DateTo: `${to}T00:00:00Z`, NSP_WorkPlan_ID: picked.join(',') });
      } catch (e) {
        setError(e.message);
        throw e;
      }
    });
    if (ok) onClose();
  };

  return createPortal(
    <div className="copy-plans">
      <div className="copy-plans-box" role="dialog" aria-modal="true" aria-label="Ambil dari Rencana Kerja">
        <header>
          <h2>Ambil dari Rencana Kerja</h2>
          <button type="button" className={btn} disabled={busy} onClick={onClose}>Tutup</button>
        </header>
        <div className="copy-plans-filter">
          <label>Dari<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>Sampai<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label>Cari<input type="search" className={inputCls} placeholder="No. dokumen atau catatan" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        </div>
        {error && <p role="alert" className="copy-plans-error">{error}</p>}
        <div className="copy-plans-list">
          <table>
            <thead>
              <tr>
                <th><input type="checkbox" aria-label="Pilih semua" checked={all} onChange={toggleAll} /></th>
                <th>No. Dokumen</th><th>Tanggal</th><th>Departemen</th><th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={picked.includes(p.id) ? 'is-selected' : ''} onClick={() => toggle(p.id)}>
                  <td><input type="checkbox" aria-label={`Pilih ${p.DocumentNo}`} checked={picked.includes(p.id)} onChange={() => toggle(p.id)} onClick={(e) => e.stopPropagation()} /></td>
                  <td>{p.DocumentNo}</td>
                  <td>{p.DateDoc?.slice(0, 10)}</td>
                  <td>{p.C_Activity_ID?.identifier}</td>
                  <td>{p.Description}</td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={5}>{loading ? 'Memuat...' : 'Tidak ada Rencana Kerja Completed.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <footer>
          <span>{picked.length} dipilih</span>
          <button type="button" className={btn} style={dark} disabled={busy || !picked.length} onClick={submit}>
            {busy ? 'Mengambil...' : 'Ambil baris terpilih'}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

export default function CopyPlans({ surveyId, act, busy }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="proc-copy border border-slate-300 bg-white">
      <button type="button" className={`${btn} copy-plans-open`} style={dark} disabled={busy} onClick={() => setOpen(true)}>
        <TbFileImport size={18} aria-hidden="true" />Ambil dari Rencana Kerja
      </button>
      {open && <CopyPlansModal surveyId={surveyId} act={act} busy={busy} onClose={() => setOpen(false)} />}
    </div>
  );
}
