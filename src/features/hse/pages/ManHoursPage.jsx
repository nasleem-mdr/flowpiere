import React, { useEffect, useState } from 'react';
import '@/css/HseDashboard.css';
import '@/css/ManHours.css';
import ConfirmModal from '../shared/components/ConfirmModal';
import useManHours, { totalHours } from '../shared/hooks/useManHours';
import useFillHeight from '../shared/hooks/useFillHeight';

const today = () => new Date().toLocaleDateString('en-CA');
const num = (v) => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const PARTS = [['Headcount', 'Orang'], ['HoursPerPerson', 'Jam/orang'], ['OvertimeHours', 'Lembur (jam)'], ['AbsentHours', 'Tidak hadir (jam)']];

function NumberInput({ label, ...props }) {
  return <label><span>{label}</span><input type="number" min="0" step="any" inputMode="decimal" {...props} /></label>;
}

function OrgSelect({ orgs, ...props }) {
  return <label><span>Organisasi</span><select required {...props}><option value="">Pilih…</option>{orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;
}

function AddForm({ orgs, busy, onAdd }) {
  const empty = { DateDoc: today(), orgId: '', Headcount: '', HoursPerPerson: '8', OvertimeHours: '', AbsentHours: '', ManHours: '', Description: '' };
  const [form, setForm] = useState(empty);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const hasPeople = Number(form.Headcount) > 0;
  const submit = async (e) => {
    e.preventDefault();
    // Form tambah tidak punya lembur/absen; keduanya diisi di daftar
    const values = hasPeople ? form : { ...form, HoursPerPerson: '' };
    if (await onAdd(values)) setForm(empty);
  };
  return (
    <form className="mh-add" onSubmit={submit}>
      <div className="mh-add-info">
        <OrgSelect orgs={orgs} value={form.orgId} onChange={set('orgId')} />
        <label><span>Tanggal</span><input type="date" required max={today()} value={form.DateDoc} onChange={set('DateDoc')} /></label>
        <label className="mh-wide"><span>Keterangan</span><textarea rows={4} maxLength={255} value={form.Description} onChange={set('Description')} /></label>
      </div>
      <div className="mh-add-hours">
        <NumberInput label="Orang/Headcount :" step="1" value={form.Headcount} onChange={set('Headcount')} />
        <NumberInput label="Jam/Orang :" max="24" disabled={!hasPeople} value={hasPeople ? form.HoursPerPerson : ''} onChange={set('HoursPerPerson')} />
        <hr />
        {/* Tanpa jumlah orang (kontraktor), total diketik langsung */}
        {hasPeople
          ? <NumberInput label="Total Jam :" readOnly value={totalHours(form)} />
          : <NumberInput label="Total Jam :" required value={form.ManHours} onChange={set('ManHours')} />}
        <button type="submit" className="mh-btn" disabled={busy}>Tambah Jam</button>
      </div>
    </form>
  );
}

function StandardModal({ orgs, standards, busy, message, onSave, onClose }) {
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

export default function ManHoursPage() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [org, setOrg] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [setup, setSetup] = useState(false);
  const [pageRef, height] = useFillHeight();
  const data = useManHours(month);
  const list = data.rows.filter((r) => !org || r.orgId === org);
  const pending = list.filter((r) => !r.IsReviewed);
  const total = list.reduce((sum, r) => sum + totalHours(r), 0);

  return (
    <div className="hsed mh-page" ref={pageRef} style={{ height }}>
      <header className="mh-top">
        <button type="button" className="mh-btn is-dark" onClick={() => setSetup(true)}>Setup Standar</button>
        <h1>Manual</h1>
      </header>

      {data.message && <p role="alert" className={data.message.error ? 'hsed-alert' : 'mh-ok'}>{data.message.text}</p>}

      <AddForm orgs={data.orgs} busy={data.busy} onAdd={data.addRow} />

      <div className="mh-toolbar">
        <label>Bulan<input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
        <label>Organisasi<select value={org} onChange={(e) => setOrg(e.target.value)}><option value="">Semua</option>{data.orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <p><strong>{num(total)}</strong> jam bulan ini, {pending.length} baris belum direview</p>
        <button type="button" className="mh-btn is-plain" disabled={data.busy || !pending.length} onClick={() => setConfirming(true)}>Review semua ({pending.length})</button>
      </div>

      <div className="mh-cols" aria-hidden="true">
        {['Orang', 'Jam/orang', 'Lembur', 'Absen', 'Keterangan', 'Aksi'].map((c) => <span key={c}>{c}</span>)}
      </div>

      <div className="mh-list">
        {data.busy && !data.rows.length && <p className="hsed-empty">Memuat…</p>}
        {!data.busy && !list.length && <p className="hsed-empty">Belum ada Man Hours pada bulan ini.</p>}

        {list.map((original) => {
          const row = data.merged(original);
          const dirty = !!data.drafts[row.id];
          const hasPeople = Number(original.Headcount) > 0;
          const date = row.DateDoc.split('-').reverse().join('-');
          return (
            <section key={row.id} className="mh-row" aria-label={`Man Hours ${date} ${row.orgName}`}>
              <p className="mh-meta">
                <span>{row.orgName}</span>
                <span>{row.source === 'AU' ? 'Otomatis' : 'Manual'}</span>
                <span>{date}</span>
                <span>{row.IsReviewed ? `Direview${row.reviewedBy ? ` ${row.reviewedBy}` : ''}` : 'Belum direview'}</span>
                <span>{num(totalHours(row))} jam</span>
              </p>
              {hasPeople
                ? PARTS.map(([f, label]) => <NumberInput key={f} label={label} value={row[f]} disabled={data.busy} onChange={(e) => data.edit(row, f, e.target.value)} />)
                : <label className="mh-total"><span>Total Man Hours</span><input type="number" min="0" step="any" inputMode="decimal" value={row.ManHours} disabled={data.busy} onChange={(e) => data.edit(row, 'ManHours', e.target.value)} /></label>}
              <label className="mh-desc"><span>Keterangan</span><input maxLength={255} value={row.Description} disabled={data.busy} onChange={(e) => data.edit(row, 'Description', e.target.value)} /></label>
              <div className="mh-actions">
                <button type="button" className="mh-btn" disabled={data.busy || !dirty} onClick={() => data.saveRow(original)}>Simpan</button>
                {!row.IsReviewed && <button type="button" className="mh-btn is-plain" title="Simpan & review" disabled={data.busy} onClick={() => data.saveRow(original, true)}>Review</button>}
              </div>
            </section>
          );
        })}
      </div>

      {setup && <StandardModal orgs={data.orgs} standards={data.standards} busy={data.busy} message={data.message} onSave={data.saveStandard} onClose={() => setSetup(false)} />}

      <ConfirmModal
        isOpen={confirming}
        title="Review semua"
        message={`${pending.length} baris akan ditandai sudah direview. Pastikan lembur dan ketidakhadiran sudah diisi.`}
        confirmLabel="Review"
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); data.reviewAll(pending); }}
      />
    </div>
  );
}
