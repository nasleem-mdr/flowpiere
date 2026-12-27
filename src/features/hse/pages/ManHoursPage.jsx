import React, { useEffect, useState } from 'react';
import '@/css/HseDashboard.css';
import '@/css/ManHours.css';
import ConfirmModal from '../shared/components/ConfirmModal';
import { NumberInput, OrgSelect } from '../shared/components/ManHoursFields';
import ManHoursGenerateModal from '../shared/components/ManHoursGenerateModal';
import ManHoursReviewConfirmModal from '../shared/components/ManHoursReviewConfirmModal';
import ManHoursStandardModal from '../shared/components/ManHoursStandardModal';
import useManHours, { totalHours } from '../shared/hooks/useManHours';
import EquipmentTemplateTab from '../shared/components/EquipmentTemplateTab';
import PersonnelTemplateTab from '../shared/components/PersonnelTemplateTab';
import useFillHeight from '../shared/hooks/useFillHeight';
import { num, today, toDisplayDate } from '../shared/utils/manHoursFormat';

const PARTS = [['Headcount', 'Orang'], ['HoursPerPerson', 'Jam/orang'], ['OvertimeHours', 'Lembur (jam)'], ['AbsentHours', 'Tidak hadir (jam)']];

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

function ManualManHours() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [org, setOrg] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [setup, setSetup] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reviewId, setReviewId] = useState(null);
  const [pageRef, height] = useFillHeight();
  const data = useManHours(month);
  const reviewRow = data.rows.find((r) => r.id === reviewId);
  const list = data.rows.filter((r) => !org || r.orgId === org);
  const pending = list.filter((r) => !r.IsReviewed);
  const total = list.reduce((sum, r) => sum + totalHours(r), 0);

  return (
    <div className="hsed mh-page" ref={pageRef} style={{ height }}>
      <header className="mh-top">
        <div className="mh-title">
          <h1>Man Hours</h1>
          <p>Input Manual Man hours</p>
        </div>
        <div className="mh-top-actions">
          <button type="button" className="mh-btn" onClick={() => setGenerating(true)}>Generate Daily Man Hours</button>
          <button type="button" className="mh-btn is-dark" onClick={() => setSetup(true)}>Setup Standar</button>
        </div>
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
          const date = toDisplayDate(row.DateDoc);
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
                {!row.IsReviewed && <button type="button" className="mh-btn is-plain" disabled={data.busy} onClick={() => setReviewId(row.id)}>Review</button>}
              </div>
            </section>
          );
        })}
      </div>

      {setup && <ManHoursStandardModal orgs={data.orgs} standards={data.standards} busy={data.busy} message={data.message} onSave={data.saveStandard} onClose={() => setSetup(false)} />}

      {generating && <ManHoursGenerateModal standards={data.standards} busy={data.busy} message={data.message} onGenerate={data.generate} onClose={() => setGenerating(false)} />}

      {reviewRow && (
        <ManHoursReviewConfirmModal
          row={data.merged(reviewRow)}
          dirty={!!data.drafts[reviewRow.id]}
          busy={data.busy}
          message={data.message}
          onConfirm={(note) => data.saveRow(reviewRow, true, { Description: note })}
          onClose={() => setReviewId(null)}
        />
      )}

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

const TABS = [['manual', 'Manual Man Hours'], ['equipment', 'Equipment Template'], ['personnel', 'Personnel Template']];

export default function ManHoursPage() {
  const [tab, setTab] = useState('manual');
  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <nav className="mh-tabs" role="tablist">
        <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#e3b505" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M8 24c0-22 32-22 32 0M5 24h38v5H5zM19 9v11M29 9v11M7 35h34c0 12-14 10-17 4-3 6-17 8-17-4z" />
        </svg>
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>
      {/* Tab manual tetap terpasang agar isian yang belum disimpan tidak hilang */}
      <div hidden={tab !== 'manual'}><ManualManHours /></div>
      {tab !== 'manual' && (
        tab === 'equipment' ? <EquipmentTemplateTab /> : <PersonnelTemplateTab />
      )}
    </div>
  );
}
