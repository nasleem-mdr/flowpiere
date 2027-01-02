import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { TbTool } from 'react-icons/tb';
import { fetchAll } from '@/shared/api/recordApi';
import { inputCls } from '@/features/management/shared/utils/formUtils';
import { runProcess } from '../procureForms';
import { btn, dark } from './common';
import './CopyPlans.css';

// Salin alat dari satu atau beberapa Template Tools ke tab Tools
function CopyToolsModal({ planId, scopes = [], act, busy, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [picked, setPicked] = useState([]);
  const [scope, setScope] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAll('nsp_tooltemplate', '$filter=IsActive eq true&$orderby=Name')
      .then(setTemplates)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const toggle = (id) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const submit = async () => {
    setError('');
    const ok = await act(async () => {
      try {
        return await runProcess('nsp_copytooltemplate', 'nsp_workplan', planId, {
          NSP_ToolTemplate_ID: picked.join(','), ...(scope && { NSP_WorkPlanScope_ID: Number(scope) }) });
      } catch (e) {
        setError(e.message);
        throw e;
      }
    });
    if (ok) onClose();
  };

  return createPortal(
    <div className="copy-plans">
      <div className="copy-plans-box" role="dialog" aria-modal="true" aria-label="Ambil Tools">
        <header>
          <h2>Ambil Tools</h2>
          <button type="button" className={btn} disabled={busy} onClick={onClose}>Tutup</button>
        </header>
        <label>Ruang Lingkup
          <select className={inputCls} value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">Tanpa</option>
            {scopes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="copy-plans-error">{error}</p>}
        <div className="copy-plans-list">
          <table>
            <thead>
              <tr><th aria-label="Pilih" /><th>Nama Template</th><th>Catatan</th></tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id} className={picked.includes(t.id) ? 'is-selected' : ''} onClick={() => toggle(t.id)}>
                  <td><input type="checkbox" aria-label={`Pilih ${t.Name}`} checked={picked.includes(t.id)} onChange={() => toggle(t.id)} onClick={(e) => e.stopPropagation()} /></td>
                  <td>{t.Name}</td>
                  <td>{t.Description}</td>
                </tr>
              ))}
              {!templates.length && <tr><td colSpan={3}>{loading ? 'Memuat...' : 'Belum ada Template Tools.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <footer>
          <span>{picked.length} dipilih</span>
          <button type="button" className={btn} style={dark} disabled={busy || !picked.length} onClick={submit}>
            {busy ? 'Mengambil...' : 'Ambil tools'}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

export default function CopyTools({ planId, scopes, act, busy }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${btn} copy-plans-open`} disabled={busy} onClick={() => setOpen(true)}>
        <TbTool size={16} aria-hidden="true" />Ambil Tools
      </button>
      {open && <CopyToolsModal planId={planId} scopes={scopes} act={act} busy={busy} onClose={() => setOpen(false)} />}
    </>
  );
}
