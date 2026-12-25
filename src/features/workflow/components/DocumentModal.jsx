// components/DocumentModal.jsx
// Buka dokumen yang sedang di-approve tanpa meninggalkan halaman approval.
import React, { useCallback, useEffect, useState } from 'react';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAll, fromApi, toApi, save } from '@/features/hse/shared/api/permitApi';
import { DOCUMENT_CONFIG } from '../utils/documentModalConfig';
import '@/css/WorkflowApproval.document.css';

function display(value) {
  if (value === true) return 'Ya';
  if (value === false) return 'Tidak';
  if (value && typeof value === 'object') return value.identifier ?? value.id;
  const date = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/);
  if (date) return `${date[3]}-${date[2]}-${date[1]}${date[4] && date[4] !== '00:00' ? ` ${date[4]}` : ''}`;
  return String(value);
}
// Hanya kolom ini yang tampil di header, sesuai urutan. Tiap tabel bisa memakai nama
// kolom berbeda: diambil kolom pertama yang terisi, yang kosong tidak ditampilkan.
const HEADER_FIELDS = [
  ['Document No', ['DocumentNo']],
  ['Doc Date', ['DateDoc', 'DateOrdered', 'DateInvoiced', 'MovementDate', 'DateTrx']],
  ['Work Reference', ['HSE_WorkReference_ID']],
  ['Description', ['Description', 'Finding', 'Name']],
  ['PIC', ['PIC_ID', 'WorkSupervisor_ID', 'Owner_ID']],
  ['Business Partner', ['C_BPartner_ID']],
  ['HIRA', ['HSE_HIRA_ID']],
  ['Lokasi', ['WorkLocation']],
];
const headerFields = (record) => HEADER_FIELDS.flatMap(([label, columns]) => {
  const column = columns.find((c) => record[c] !== undefined && record[c] !== null && record[c] !== '');
  return column ? [{ label, value: display(record[column]) }] : [];
});

// HIRA, Incident, dll. tidak punya Business Partner: ambil dari Work Reference-nya
async function loadDocument(table, recordId) {
  const doc = await idempiereApi(`/models/${table}/${recordId}`);
  const reference = fkId(doc.HSE_WorkReference_ID);
  if (!doc.C_BPartner_ID && reference) {
    const source = await idempiereApi(`/models/hse_workreference/${reference}?$select=C_BPartner_ID`).catch(() => null);
    if (source?.C_BPartner_ID) return { ...doc, C_BPartner_ID: source.C_BPartner_ID };
  }
  return doc;
}

async function loadSection(section, recordId) {
  const records = await fetchAll(section.table,
    `$filter=${section.parent} eq ${recordId} and IsActive eq true&$orderby=${section.order}`);
  return records.map((r) => ({
    id: r.id,
    locked: !!(section.lockedBy && fkId(r[section.lockedBy])),
    ...Object.fromEntries(section.cols.map(([f, , t]) => [f, fromApi(r[f], t)])),
  }));
}

export default function DocumentModal({ activity, title, fallbackLines, onClose, onSaved }) {
  const table = activity?.['table-name']?.toLowerCase();
  const recordId = activity?.record_id;
  const config = DOCUMENT_CONFIG[table];

  const [record, setRecord] = useState(null);
  const [rows, setRows] = useState({});
  const [tab, setTab] = useState(config?.sections[0].key);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    const doc = await loadDocument(table, recordId);
    const entries = await Promise.all((config?.sections || []).map(async (s) => [s.key, await loadSection(s, recordId)]));
    setRecord(doc);
    setRows(Object.fromEntries(entries));
  }, [table, recordId, config]);

  useEffect(() => {
    load().catch((e) => setMessage({ error: true, text: e.message })).finally(() => setBusy(false));
  }, [load]);

  const dirtyCount = Object.values(rows).flat().filter((r) => r.dirty).length;
  const close = useCallback(() => {
    if (busy && record) return; // sedang menyimpan
    if (dirtyCount && !window.confirm('Perubahan belum disimpan. Tutup dokumen?')) return;
    onClose();
  }, [busy, record, dirtyCount, onClose]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const section = config?.sections.find((s) => s.key === tab);
  const status = record && config ? fkId(record[config.statusColumn]) : null;
  const editable = !!section && section.open.includes(status);
  const list = rows[tab] || [];
  const required = list.filter((r) => section && r[section.required]);

  const edit = (id, field, value) => setRows((s) => ({
    ...s, [tab]: s[tab].map((r) => (r.id === id ? { ...r, [field]: value, dirty: true } : r)),
  }));

  async function persist() {
    setBusy(true);
    setMessage(null);
    let saved = 0;
    try {
      for (const s of config.sections) {
        for (const row of (rows[s.key] || []).filter((r) => r.dirty)) {
          const body = Object.fromEntries(s.cols
            .filter(([f]) => s.edit.includes(f) && !(row.locked && f !== 'IsCertified'))
            .map(([f, , t]) => [f, t === 'check' ? !!row[f] : toApi(row[f], t)]));
          await save(s.table, row.id, body);
          saved += 1;
          // Tandai tersimpan per baris, agar sisa yang gagal tetap terlihat belum disimpan
          setRows((all) => ({ ...all, [s.key]: all[s.key].map((r) => (r.id === row.id ? { ...r, dirty: false } : r)) }));
        }
      }
      await load();
      setMessage({ text: 'Perubahan disimpan.' });
    } catch (e) {
      setMessage({ error: true, text: e.message });
    } finally {
      setBusy(false);
      if (saved) onSaved?.();
    }
  }

  return (
    <div className="wfdoc-overlay">
      <div className="wfdoc" role="dialog" aria-modal="true" aria-label={title}>
        <header className="wfdoc__head">
          <div>
            <h2>{title} {record?.DocumentNo}</h2>
            <p>{activity.summary || activity['node-name']}</p>
          </div>
          <button type="button" className="wf-iconbtn" onClick={close} aria-label="Tutup">✕</button>
        </header>

        <div className="wfdoc__body">
          {message && <div role="alert" className={`wfdoc__alert${message.error ? ' is-error' : ''}`}>{message.text}</div>}
          {!record && busy && <div className="wf-state">Memuat dokumen…</div>}

          {record && (
            <dl className="wfdoc__fields">
              {headerFields(record).map((f) => (
                <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>
              ))}
            </dl>
          )}

          {record && config && (
            <>
              <div className="wfdoc__tabs">
                {config.sections.map((s) => (
                  <button type="button" key={s.key} aria-pressed={tab === s.key} onClick={() => setTab(s.key)}>
                    {s.label} ({rows[s.key]?.length || 0})
                  </button>
                ))}
              </div>
              <p className="wfdoc__hint">
                {!editable ? `Terkunci pada status ${display(record[config.statusColumn])}, hanya bisa dibaca.`
                  : `${required.filter((r) => r[section.done]).length} dari ${required.length} item wajib sudah dipenuhi.`}
              </p>
              {!list.length && <div className="wf-state">Belum ada data.</div>}
              {list.map((row) => (
                <div key={row.id} className="wfdoc__row">
                  <strong>{row[section.title]}{row[section.required] && <span className="wfdoc__req"> *</span>}</strong>
                  <div className="wfdoc__inputs">
                    {section.cols.filter(([f]) => section.edit.includes(f)).map(([f, label, type]) => {
                      const disabled = busy || !editable || (row.locked && f !== 'IsCertified');
                      return (
                        <label key={f} className={type === 'check' ? 'is-check' : ''}>
                          {type !== 'check' && <span>{label}</span>}
                          {type === 'check'
                            ? <input type="checkbox" checked={!!row[f]} disabled={busy || !editable || row.locked} onChange={(e) => edit(row.id, f, e.target.checked)} />
                            : <input type={type} value={row[f] ?? ''} disabled={disabled} onChange={(e) => edit(row.id, f, e.target.value)} />}
                          {type === 'check' && <span>{label}</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}

          {record && !config && fallbackLines?.rows?.length > 0 && (
            <div className="wf-detail__tablewrap">
              <table className="wf-table">
                <thead><tr>{fallbackLines.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
                <tbody>
                  {fallbackLines.rows.map((r, i) => (
                    <tr key={r.id ?? i}>{fallbackLines.columns.map((c) => <td key={c.key}>{r[c.key]}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <footer className="wfdoc__foot">
          <button type="button" className="wf-btn wf-btn--ghost" onClick={close}>Tutup</button>
          {config && (
            <button type="button" className="wf-btn wf-btn--primary" disabled={busy || !dirtyCount} onClick={persist}>
              Simpan{dirtyCount ? ` (${dirtyCount})` : ''}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}