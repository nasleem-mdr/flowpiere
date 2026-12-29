import React, { useState } from 'react';
import useIncidentDocument from '../shared/hooks/useIncidentDocument';
import SheetHeader from '../shared/components/SheetHeader';
import Field from '../shared/components/Field';
import IncidentDetail from '../shared/components/IncidentDetail';
import { inputCls, withCurrent } from '../shared/utils/hseUtils';
import { HEADER, FLAGS, STATUS, NEXT, LOADABLE } from '../shared/utils/incidentFields';
import '@/css/SeoForm.css';
import '@/css/IncidentForm.css';

function IncidentContent() {
  const form = useIncidentDocument();
  const { id, doc, header, options, labels, busy, open, status, message, change } = form;
  const [note, setNote] = useState('');
  const hasPermit = !!header.HSE_Permit_ID;
  const next = NEXT[status];
  const visible = HEADER.filter(([f]) => (f !== 'PermitExceptionReason' || !hasPermit) && (f !== 'MissingHazard' || header.IsHazardMissing));

  return (
    <div className="seo-page">
      <div className="seo-card inc-card">
        <SheetHeader title="INCIDENT REPORT" text="Pilih Permit to Work sebagai rujukan. Data personil, alat, checklist dan HIRA terisi saat disimpan." />
        <div className="seo-bar">
          <div className="seo-doc">
            <select aria-label="Nomor dokumen" className={inputCls} value={id || ''} onChange={(e) => form.openDoc(e.target.value)}>
              <option value="">Dokumen baru</option>
              {withCurrent(options.docs, id, doc?.DocumentNo).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <span className="text-sm">/ {STATUS[status]}</span>
          </div>
          <button disabled={busy || !open} onClick={form.save}>Simpan</button>
          {doc && open && hasPermit && LOADABLE.includes(status) && <button disabled={busy} onClick={form.loadPermit}>Ambil data PTW</button>}
          {doc && open && ['IN', 'AO'].includes(status) && <button disabled={busy} onClick={form.createCapa}>Buat CAPA</button>}
          {doc && open && status === 'VF' && <button disabled={busy} onClick={form.submit}>Ajukan penutupan</button>}
        </div>
        {doc && open && next && (
          <div className="inc-status">
            <input aria-label="Catatan status" placeholder="Catatan status (opsional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" disabled={busy} onClick={() => { form.changeStatus(next, note); setNote(''); }}>Ubah ke {STATUS[next]}</button>
          </div>
        )}
        {message && <div role="alert" className={`seo-alert rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</div>}
        <section className="seo-grid">
          {visible.map((f) => (
            <Field key={f[0]} field={f} values={header} value={header[f[0]]}
              options={f[2] === 'ref' ? { ...options, [f[4]]: withCurrent(options[f[4]], header[f[0]], labels[f[0]]) } : options}
              disabled={!open || (f[0] === 'HSE_WorkReference_ID' && hasPermit)} onChange={(v) => change(f[0], v)} />
          ))}
          {[['HSE_HIRA_ID', 'HIRA'], ['HSE_JSA_ID', 'JSA']].map(([f, label]) => (
            <label key={f}><span>{label}</span><input readOnly disabled value={(hasPermit && labels[f]) || '-'} /></label>
          ))}
          <div className="inc-flags">
            {FLAGS.map(([f, label]) => (
              <label key={f}><input type="checkbox" checked={!!header[f]} disabled={!open} onChange={(e) => change(f, e.target.checked)} />{label}</label>
            ))}
          </div>
        </section>
        {doc && <IncidentDetail key={id} rows={form.rows} editable={open && !busy} editRow={form.editRow} addRow={form.addRow} dropRow={form.dropRow} />}
      </div>
    </div>
  );
}


// Scroll halaman: tinggi mengikuti sisa layar, isi dibiarkan memanjang
import useIncidentHeight from '../shared/hooks/useFillHeight';

const INCIDENT_SCROLL_CSS = `
.inc-scroll-page > *, .inc-scroll-page .permit-wrap, .inc-scroll-page .permit-wrap > * {
  height: auto !important; max-height: none !important; overflow: visible !important;
}`;

export default function IncidentScrollPage() {
  const [ref, height] = useIncidentHeight();
  return (
    <div ref={ref} className="inc-scroll-page" style={{ height, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 24 }}>
      <style>{INCIDENT_SCROLL_CSS}</style>
      <IncidentContent />
    </div>
  );
}
