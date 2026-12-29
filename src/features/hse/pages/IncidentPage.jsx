import React, { useState } from 'react';
import useIncidentDocument from '../shared/hooks/useIncidentDocument';
import useFillHeight from '../shared/hooks/useFillHeight';
import Field from '../shared/components/Field';
import IconButton from '../shared/components/IconButton';
import IncidentDetail from '../shared/components/IncidentDetail';
import { withCurrent } from '../shared/utils/hseUtils';
import { HEADER, FLAGS, STATUS, NEXT, LOADABLE } from '../shared/utils/incidentFields';
import '@/css/IncidentForm.css';

const LABELS = { WorkLocation: 'Lokasi kerja', HSE_WorkReference_ID: 'Work Reference' };
const byName = Object.fromEntries(HEADER.map((f) => [f[0], LABELS[f[0]] ? [f[0], LABELS[f[0]], ...f.slice(2)] : f]));

export default function IncidentPage() {
  const form = useIncidentDocument();
  const { id, doc, header, options, labels, busy, open, status, message, change } = form;
  const [note, setNote] = useState('');
  const [ref, height] = useFillHeight();
  const hasPermit = !!header.HSE_Permit_ID;
  const next = NEXT[status];
  const ready = !!doc && open && !busy;

  const docs = withCurrent(options.docs, id, doc?.DocumentNo);
  const at = docs.findIndex(([v]) => String(v) === String(id));
  const nav = [['first', 'Pertama', 0], ['prev', 'Sebelumnya', at - 1], ['next', 'Berikutnya', at + 1], ['last', 'Terakhir', docs.length - 1]];

  const field = (name) => {
    const f = byName[name];
    return (
      <Field key={name} field={f} values={header} value={header[name]}
        options={f[2] === 'ref' ? { ...options, [f[4]]: withCurrent(options[f[4]], header[name], labels[name]) } : options}
        disabled={!open || (name === 'HSE_WorkReference_ID' && hasPermit)} onChange={(v) => change(name, v)} />
    );
  };
  const related = (name, label) => (
    <label><span>{label}</span><input readOnly disabled value={(hasPermit && labels[name]) || ''} /></label>
  );

  return (
    <div className="inc-page" ref={ref} style={{ height }}>
      <div className="inc-sheet">
        <header className="inc-head">
          <div className="inc-title">
            <h1>INCIDENT</h1>
            <p>{doc ? doc.DocumentNo : 'Dokumen baru'} / {STATUS[status]}</p>
          </div>
          <button type="button" className="inc-btn" disabled={!ready || !['IN', 'AO'].includes(status)} onClick={form.createCapa}>Buat CAPA</button>
          <div className="inc-nav">
            {nav.map(([icon, label, to]) => (
              <IconButton key={label} icon={icon} label={label} size={26} disabled={to < 0 || to >= docs.length || to === at} onClick={() => form.openDoc(docs[to][0])} />
            ))}
            <span>{at + 1}/{docs.length}</span>
            <IconButton icon="plus" label="Dokumen baru" variant="add" size={26} onClick={() => form.openDoc('')} />
            <select aria-label="Nomor dokumen" value={id || ''} onChange={(e) => form.openDoc(e.target.value)}>
              <option value="">Dokumen baru</option>
              {/* cukup nomor dokumen, uraian sudah tampil di form */}
              {docs.map(([v, l]) => <option key={v} value={v}>{String(l).split(' - ')[0]}</option>)}
            </select>
          </div>
          <button type="button" className="inc-btn" disabled={busy || !open} onClick={form.save}>Simpan</button>
          <button type="button" className="inc-btn" disabled={!ready || !hasPermit || !LOADABLE.includes(status)} onClick={form.loadPermit}>Ambil data</button>
          <button type="button" className="inc-btn is-submit" disabled={!ready} onClick={form.submit}>Ajukan</button>
        </header>

        <div className="inc-body">
          <div className="inc-info">
            {message && <p role="alert" className={message.error ? 'inc-error' : 'inc-ok'}>{message.text}</p>}
            {ready && next && (
              <div className="inc-status">
                <input aria-label="Catatan status" placeholder="Catatan status (opsional)" value={note} onChange={(e) => setNote(e.target.value)} />
                <button type="button" className="inc-btn" onClick={() => { form.changeStatus(next, note); setNote(''); }}>Ubah ke {STATUS[next]}</button>
              </div>
            )}
          </div>
          <section className="inc-grid">
            {field('HSE_Permit_ID')}{field('Classification')}
            {field('WorkLocation')}{field('HSE_WorkReference_ID')}
            {field('EventDate')}
            <div className="inc-flags">
              {FLAGS.map(([f, label]) => (
                <label key={f}><span>{label}</span><input type="checkbox" checked={!!header[f]} disabled={!open} onChange={(e) => change(f, e.target.checked)} /></label>
              ))}
            </div>
            {!hasPermit && field('PermitExceptionReason')}
            {header.IsHazardMissing && field('MissingHazard')}
            {['Description', 'ImmediateAction', 'ActualImpact', 'PotentialImpact'].map(field)}
            {related('HSE_HIRA_ID', 'HIRA')}{related('HSE_JSA_ID', 'JSA')}
          </section>
        </div>

        <IncidentDetail key={id || 'new'} saved={!!doc} rows={form.rows} editable={open && !busy} editRow={form.editRow} addRow={form.addRow} dropRow={form.dropRow} />
      </div>
    </div>
  );
}
