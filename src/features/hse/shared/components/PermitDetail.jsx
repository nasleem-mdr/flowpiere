import React, { useState } from 'react';
import IconButton from '../../shared/components/IconButton';
import { DETAIL_TABS } from '../utils/permitFields';
import { fieldCls, fieldStyle } from './PermitHeaderForm';

export default function PermitDetail({ doc, status, busy, options, rows, patchRow, addRow, dropRow }) {
  const [tab, setTab] = useState('personnel');
  const { cols, open, noDelete, label } = DETAIL_TABS[tab];
  const tabOpen = !!doc && open.includes(status);
  const mandatory = rows.checklist.filter((r) => r.IsMandatory);

  // Pilih master: isi pratinjau seperti callout iDempiere; kosongkan: isian manual
  const pickTemplate = (key, value) => {
    const t = options.templates.find((x) => String(x.id) === value);
    patchRow(tab, key, {
      HSE_PersonnelTemplate_ID: value,
      ...Object.fromEntries(['Name', 'PersonnelRole', 'CertificateNo'].map((f) => [f, t?.[f] ?? ''])),
    });
  };

  const cell = (row, [f, l, type]) => {
    if (type === 'check') return <input type="checkbox" aria-label={l} className="size-5 accent-cyan-500" checked={!!row[f]} disabled={!tabOpen} onChange={(e) => patchRow(tab, row.key, { [f]: e.target.checked })} />;
    const props = { 'aria-label': l, className: fieldCls, style: fieldStyle, value: row[f] ?? '' };
    if (type === 'template') {
      const current = String(row[f] ?? '');
      return (
        <select {...props} disabled={!tabOpen} onChange={(e) => pickTemplate(row.key, e.target.value)}>
          <option value="">Orang luar (manual)</option>
          {current && !options.templates.some((t) => String(t.id) === current) && <option value={current}>{row.Name}</option>}
          {options.templates.map((t) => <option key={t.id} value={t.id}>{t.Name}</option>)}
        </select>
      );
    }
    const locked = tab === 'personnel' && (f === 'SeqNo' || !!row.HSE_PersonnelTemplate_ID);
    return <input type={type} {...props} disabled={!tabOpen || locked} onChange={(e) => patchRow(tab, row.key, { [f]: e.target.value })} />;
  };

  return (
    <section>
      <div className="flex items-center justify-between gap-3 border-y-2 border-cyan-300" style={{ padding: '10px clamp(16px, 4vw, 56px)' }}>
        <div className="flex gap-4 overflow-x-auto">
          {Object.entries(DETAIL_TABS).map(([k, t]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="whitespace-nowrap text-sm font-bold uppercase" style={{ padding: '8px 2px', borderBottom: `4px solid ${tab === k ? '#22d3ee' : '#e5e5e5'}` }}>{t.label}</button>
          ))}
        </div>
        <IconButton icon="plus" label={`Tambah ${label.toLowerCase()}`} variant="add" disabled={!tabOpen || busy} onClick={() => addRow(tab)} />
      </div>
      {tab === 'checklist' && <p className="text-xs font-semibold" style={{ padding: '12px 24px 0' }}>{mandatory.filter((r) => r.IsChecked).length} dari {mandatory.length} item wajib sudah dicek</p>}
      <div className="overflow-x-auto" style={{ padding: '12px clamp(16px, 4vw, 56px) 24px' }}>
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr>{cols.map(([f, l]) => <th key={f} className="p-1 text-center font-normal">{l}</th>)}<th /></tr></thead>
          <tbody>
            {rows[tab].map((row) => (
              <tr key={row.key}>
                {cols.map((col) => <td key={col[0]} className={`p-1 text-center ${col[2] === 'number' ? 'w-20' : ''}`}>{cell(row, col)}</td>)}
                <td className="w-12 p-1 text-center">
                  {tabOpen && (!noDelete || !row.id) && <IconButton icon="minus" label="Hapus baris" variant="remove" size={25} disabled={busy} onClick={() => dropRow(tab, row)} />}
                    
                </td>
              </tr>
            ))}
            {!rows[tab].length && <tr><td colSpan={cols.length + 1} className="p-6 text-center text-neutral-500">
              {!doc ? 'Simpan header dulu untuk mengisi detail.' : tab === 'monitor' && !tabOpen ? 'Monitoring bisa diisi setelah permit aktif.' : 'Belum ada data.'}
            </td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}