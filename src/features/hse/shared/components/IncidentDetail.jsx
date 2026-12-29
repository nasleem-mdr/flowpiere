import React, { useState } from 'react';
import { TABS, STATUS } from '../utils/incidentFields';

export default function IncidentDetail({ saved, rows, editable, editRow, addRow, dropRow }) {
  const [tab, setTab] = useState('person');
  const { cols, manual, readOnly } = TABS[tab];
  const canEdit = saved && editable && !readOnly;

  const cell = (row, [f, label, type]) => {
    const value = row[f];
    if (type === 'ro' || (f === 'Name' && row.fromPermit)) {
      if (f === 'Created') return String(value || '').slice(0, 16).replace('T', ' ');
      if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
      return STATUS[value] || value || '-';
    }
    const props = { 'aria-label': label, disabled: !canEdit, onChange: (e) => editRow(tab, row.key, f, type === 'check' ? e.target.checked : e.target.value) };
    if (type === 'check') return <input type="checkbox" checked={value === true || value === 'Y'} {...props} />;
    if (Array.isArray(type)) return (
      <select value={value || ''} {...props}>
        <option value="">Pilih...</option>
        {type.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    );
    return <textarea rows={1} value={value || ''} {...props} />;
  };

  return (
    <div className="inc-detail">
      <div className="inc-bar">
        <div className="inc-tabs" role="tablist">
          {Object.entries(TABS).map(([key, t]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{t.label}</button>
          ))}
        </div>
        {manual && <button type="button" className="inc-btn" disabled={!canEdit} onClick={() => addRow(tab)}>Tambah</button>}
      </div>
      <div className="inc-scroll">
        {tab === 'investigation' ? rows[tab].map((row) => (
          <div className="inc-grid inc-record" key={row.key}>
            {cols.map((c) => <label key={c[0]}><span>{c[1]}</span>{cell(row, c)}</label>)}
            <div>{canEdit && <button type="button" className="inc-delete" onClick={() => dropRow(tab, row)}>Hapus</button>}</div>
          </div>
        )) : (
          <table>
            <thead><tr>{cols.map(([f, label]) => <th key={f}>{label}</th>)}{manual && <th />}</tr></thead>
            <tbody>
              {rows[tab].map((row) => (
                <tr key={row.key}>
                  {cols.map((c) => <td key={c[0]}>{cell(row, c)}</td>)}
                  {manual && <td>{canEdit && !row.fromPermit && <button type="button" className="inc-delete" onClick={() => dropRow(tab, row)}>Hapus</button>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!rows[tab].length && <p>{!saved ? 'Simpan Incident terlebih dahulu.' : manual || readOnly ? 'Belum ada data.' : 'Pilih Permit to Work lalu Simpan untuk mengisi tab ini.'}</p>}
      </div>
    </div>
  );
}
