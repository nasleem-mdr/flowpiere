import React, { useEffect, useState } from 'react';
import { num } from '../utils/manHoursFormat';
import { NumberInput, OrgSelect } from './ManHoursFields';

export default function ManHoursStandardModal({ orgs, standards, busy, message, onSave, onClose }) {
  const [form, setForm] = useState({ orgId: '', Headcount: '', HoursPerPerson: '8' });
  const [sent, setSent] = useState(false);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const pick = (orgId) => {
    const found = standards.find((s) => s.orgId === orgId);
    setForm({ orgId, Headcount: found?.Headcount ?? '', HoursPerPerson: found?.HoursPerPerson ?? '8' });
    setSent(false);
  };
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop">
      <div className="modal-card mh-modal" role="dialog" aria-modal="true" aria-labelledby="mh-standard-title">
        <h2 id="mh-standard-title">Setup Standar</h2>
        <p>Angka untuk pengisian otomatis Senin–Jumat.</p>
        <ul>
          {standards.map((s) => <li key={s.id}>{s.orgName}: {num(s.Headcount)} orang × {num(s.HoursPerPerson)} jam = <strong>{num(s.Headcount * s.HoursPerPerson)} jam/hari</strong></li>)}
          {!standards.length && <li>Belum ada angka standar.</li>}
        </ul>
        {sent && message && <p role="alert" className={message.error ? 'hsed-alert' : 'mh-ok'}>{message.text}</p>}
        <form onSubmit={(e) => { e.preventDefault(); setSent(true); onSave(form); }}>
          <OrgSelect orgs={orgs} autoFocus value={form.orgId} onChange={(e) => pick(e.target.value)} />
          <NumberInput label="Jumlah orang" required min="1" step="1" value={form.Headcount} onChange={set('Headcount')} />
          <NumberInput label="Jam per orang" required max="24" value={form.HoursPerPerson} onChange={set('HoursPerPerson')} />
          <div className="mh-modal-actions">
            <button type="button" className="mh-btn is-plain" onClick={onClose}>Tutup</button>
            <button type="submit" className="mh-btn" disabled={busy}>Simpan standar</button>
          </div>
        </form>
      </div>
    </div>
  );
}
