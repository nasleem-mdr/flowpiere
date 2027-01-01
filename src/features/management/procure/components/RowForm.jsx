import React, { useState } from 'react';
import { fkId } from '@/api/idempiereApi';
import { save, remove } from '@/shared/api/recordApi';
import { read } from '@/features/management/shared/utils/formUtils';
import { runProcess } from '../procureForms';
import Field from './Field';
import IconAction from './IconAction';
import { btn, body } from './common';

export default function RowForm({ tab, row, parentId, doc, options, act, busy, onDone, nav }) {
  const status = fkId(doc.DocStatus);
  const draft = ['DR', 'NA', 'IN'].includes(status) && !row?.M_RequisitionLine_ID;
  const evaluating = status === 'CO' && tab.after;
  const can = (f) => tab.always || draft || (evaluating && row && tab.after.includes(f));
  const editable = draft || tab.always || (evaluating && row);
  const [values, setValues] = useState(() => (row ? read(tab.fields, row) : { VisitStatus: 'PL' }));

  // Kembali ke Table hanya kalau berhasil, supaya isian tidak hilang saat server menolak
  const submit = async () => {
    const ok = await act(async () => {
      const data = body(tab.fields.filter(([f]) => can(f)), values);
      if (!row) Object.assign(data, { [tab.parent]: parentId, AD_Org_ID: fkId(doc.AD_Org_ID) });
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
        {tab.fields.map((f) => <Field key={f[0]} field={f} values={values} options={options} value={values[f[0]]} disabled={!can(f[0])} onChange={(v) => setValues((s) => ({ ...s, [f[0]]: v }))} />)}
      </div>
    </>
  );
}
