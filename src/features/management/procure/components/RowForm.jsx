import React, { useState } from 'react';
import { TbListSearch } from 'react-icons/tb';
import { fkId } from '@/api/idempiereApi';
import { save, remove } from '@/shared/api/recordApi';
import { read } from '@/features/management/shared/utils/formUtils';
import { runProcess } from '../procureForms';
import Field from './Field';
import IconAction from './IconAction';
import ProductPickerModal from './ProductPickerModal';
import { btn, body } from './common';

export default function RowForm({ tab, row, parentId, doc, options, act, busy, onDone, nav, used }) {
  const status = fkId(doc.DocStatus);
  const draft = ['DR', 'NA', 'IN'].includes(status) && !row?.M_RequisitionLine_ID;
  const evaluating = status === 'CO' && tab.after;
  const can = (f) => tab.always || draft || (evaluating && row && tab.after.includes(f));
  const editable = draft || tab.always || (evaluating && row);
  const [values, setValues] = useState(() => (row ? read(tab.fields, row) : { VisitStatus: 'PL' }));

  const [picking, setPicking] = useState(false);
  const set = (name, v) => setValues((s) => ({ ...s, [name]: v }));
  // Nilai yang tidak diisi user pada record baru
  const fixed = () => ({ [tab.parent]: parentId, AD_Org_ID: fkId(doc.AD_Org_ID), ...(tab.type && { NSP_ResourceType: tab.type }) });

  // Baris lama: isi form saja. Baris baru: satu record per product, Kebutuhan = nama product.
  // Mengembalikan null kalau berhasil, atau pesan dan daftar product yang sudah tersimpan.
  const pick = async (items) => {
    if (row) {
      const [p] = items;
      setValues((s) => ({ ...s, M_Product_ID: p.id, C_UOM_ID: p.uomId ?? '', Description: p.name }));
      return null;
    }
    const saved = [];
    let message = '';
    const ok = await act(async () => {
      for (const p of items) {
        const data = body(tab.fields, { ...values, M_Product_ID: p.id, C_UOM_ID: p.uomId, Description: p.name, Qty: p.qty, QtyStock: '', QtyBuy: '' });
        try {
          await save(tab.table, null, { ...data, ...fixed() });
        } catch (e) {
          message = `${saved.length} dari ${items.length} baris tersimpan. Gagal di "${p.name}": ${e.message}`;
          throw new Error(message);
        }
        saved.push(p.id);
      }
      return `${saved.length} baris ${tab.label} ditambahkan`;
    });
    if (ok) { onDone(); return null; }
    return { saved, message };
  };

  // Kembali ke Table hanya kalau berhasil, supaya isian tidak hilang saat server menolak
  const submit = async () => {
    const ok = await act(async () => {
      const data = body(tab.fields.filter(([f]) => can(f)), values);
      if (!row) Object.assign(data, fixed());
      await save(tab.table, row?.id, data);
      return `${tab.label} disimpan`;
    });
    if (ok) onDone();
  };
  const destroy = async () => {
    if (!window.confirm('Hapus baris ini?')) return;
    if (await act(async () => { await remove(tab.table, row.id); return 'Dihapus'; })) onDone();
  };

  return (
    <>
      <div className="proc-actions">
        <IconAction action="save" label={`Simpan ${tab.label}`} disabled={busy || !editable} onClick={submit} />
        <button type="button" className={btn} disabled={busy} onClick={onDone}>Batal</button>
        {row && draft && <IconAction action="remove" label={`Hapus ${tab.label}`} disabled={busy} onClick={destroy} />}
        {row && tab.confirm && draft && <button type="button" className={btn} disabled={busy} onClick={() => act(() => runProcess('nsp_confirmitem', tab.table, row.id))}>Konfirmasi Item</button>}
        {nav && (
          <span className="proc-nav">
            <button type="button" className={btn} aria-label="Record sebelumnya" disabled={!nav.prev} onClick={nav.prev || undefined}>‹</button>
            {nav.text}
            <button type="button" className={btn} aria-label="Record berikutnya" disabled={!nav.next} onClick={nav.next || undefined}>›</button>
          </span>
        )}
      </div>
      {tab.info && row && <p className="proc-info">{tab.info.map((f) => row[f]?.identifier ?? (f === 'IsNeedSurvey' ? (row[f] ? 'Wajib survey' : '') : row[f])).filter(Boolean).join(' · ')}</p>}
      <div className="permit-form">
        {tab.fields.map((f) => <Field key={f[0]} field={f} values={values} options={options} value={values[f[0]]} disabled={!can(f[0])} onChange={(v) => set(f[0], v)}
          addon={f[0] === tab.picker && (
            <button type="button" aria-label="Cari Product" title="Cari Product" disabled={busy || !can(f[0])} onClick={() => setPicking(true)}>
              <TbListSearch size={18} aria-hidden="true" />
            </button>
          )} />)}
      </div>
      {picking && (
        <ProductPickerModal multiple={!row} used={used} uoms={options.uoms} busy={busy} onConfirm={pick} onClose={() => setPicking(false)}>
          {!row && (
            <>
              <label>Ruang Lingkup
                <select value={values.NSP_WorkPlanScope_ID ?? ''} onChange={(e) => set('NSP_WorkPlanScope_ID', e.target.value)}>
                  <option value="">Tanpa</option>
                  {(options.scopes || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label><input type="checkbox" checked={!!values.IsNeedSurvey} onChange={(e) => set('IsNeedSurvey', e.target.checked)} />Perlu Survey</label>
            </>
          )}
        </ProductPickerModal>
      )}
    </>
  );
}
