import React, { useState } from 'react';
import '@/css/HseDashboard.css';
import '@/css/ManHours.css';
import '@/css/PermitContainer.css';
import ConfirmModal from '../components/ConfirmModal';
import IconButton from '../components/IconButton';
import DetailView from '../components/DetailView';
import PageHead, { sidePadding } from '../components/PageHead';
import { fieldCls, fieldStyle } from '../components/PermitHeaderForm';
import ManHoursGenerateModal from '../components/ManHoursGenerateModal';
import ManHoursReviewConfirmModal from '../components/ManHoursReviewConfirmModal';
import ManHoursStandardModal from '../components/ManHoursStandardModal';
import useManHours, { totalHours } from '../hooks/useManHours';
import EquipmentTemplateTab from '../components/EquipmentTemplateTab';
import PersonnelTemplateTab from '../components/PersonnelTemplateTab';
import { num, today, toDisplayDate } from '../utils/manHoursFormat';

const newRow = (orgId) => ({ key: `new-${Date.now()}`, DateDoc: today(), orgId, Headcount: '', HoursPerPerson: '8', OvertimeHours: '', AbsentHours: '', ManHours: '', Description: '' });
const shiftMonth = (month, step) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1 + step, 1).toLocaleDateString('en-CA').slice(0, 7);
};

function ManualManHours() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [org, setOrg] = useState('');
  const [news, setNews] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [setup, setSetup] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reviewId, setReviewId] = useState(null);
  const data = useManHours(month);
  const thisMonth = today().slice(0, 7);
  const january = `${month.slice(0, 4)}-01`;
  const reviewRow = data.rows.find((r) => r.id === reviewId);
  const list = data.rows.filter((r) => !org || r.orgId === org);
  const pending = list.filter((r) => !r.IsReviewed);
  const total = list.reduce((sum, r) => sum + totalHours(r), 0);

  const editNew = (key, field, value) => setNews((n) => n.map((x) => (x.key === key ? { ...x, [field]: value } : x)));
  const dropNew = (key) => setNews((n) => n.filter((x) => x.key !== key));
  const saveNew = async (row) => {
    const hasPeople = Number(row.Headcount) > 0;
    if (!row.orgId || !row.DateDoc || !(hasPeople || Number(row.ManHours) > 0)) {
      return window.alert('Lengkapi dulu: Tanggal, Organisasi, dan Orang atau Total jam.');
    }
    // Tanpa jumlah orang (kontraktor), total diketik langsung
    if (await data.addRow(hasPeople ? row : { ...row, HoursPerPerson: '' })) dropNew(row.key);
    return null;
  };

  const addNew = () => {
    const row = newRow(org);
    setNews((n) => [row, ...n]);
    return row.key;
  };
  const isNew = (r) => !r.id;
  const hasPeople = (r) => Number(r.Headcount) > 0;
  // Baris tersimpan tanpa jumlah orang hanya bisa diubah total jamnya
  const original = (r) => data.rows.find((x) => x.id === r.id);
  const noPart = (r) => !isNew(r) && !hasPeople(original(r));
  const part = (name, label) => ({
    name, label, type: 'number', props: { min: 0, step: 'any' },
    readOnly: (r) => (isNew(r) ? name !== 'Headcount' && !hasPeople(r) : noPart(r)),
  });
  const fields = [
    { name: 'DateDoc', label: 'Tanggal', type: 'date', required: true, readOnly: (r) => !isNew(r), props: { max: today() }, text: (r) => toDisplayDate(r.DateDoc) },
    { name: 'orgId', label: 'Organisasi', type: 'select', required: true, options: data.orgs, placeholder: 'Pilih...', readOnly: (r) => !isNew(r), text: (r) => r.orgName ?? data.orgs.find(([id]) => id === r.orgId)?.[1] ?? '' },
    part('Headcount', 'Orang'), part('HoursPerPerson', 'Jam/orang'), part('OvertimeHours', 'Lembur (jam)'), part('AbsentHours', 'Tidak hadir (jam)'),
    // Total hanya diketik bila jumlah orang tidak ada
    { name: 'ManHours', label: 'Total jam', type: 'number', props: { min: 0, step: 'any' }, readOnly: (r) => (isNew(r) ? hasPeople(r) : !noPart(r)), text: (r) => num(totalHours(r)) },
    { name: 'Description', label: 'Keterangan', type: 'text', props: { maxLength: 255 } },
    { name: 'source', label: 'Sumber', type: 'text', readOnly: true, text: (r) => (r.source === 'AU' ? 'Otomatis' : 'Manual') },
    { name: 'status', label: 'Status', type: 'text', readOnly: true, text: (r) => (isNew(r) ? 'Baru' : r.IsReviewed ? `Direview${r.reviewedBy ? ` ${r.reviewedBy}` : ''}` : 'Belum direview') },
  ];
  const rows = [...news, ...list.map((r) => ({ ...data.merged(r), key: r.id }))];

  return (
    <div className="border-2 border-cyan-300 bg-white">
      <PageHead title="Man Hours" text="Pilih bulan, lalu isi Man Hours manual pada daftar di bawah.">
        <IconButton icon="first" label="Januari" size={32} disabled={month === january} onClick={() => setMonth(january)} />
        <IconButton icon="prev" label="Bulan sebelumnya" size={32} onClick={() => setMonth(shiftMonth(month, -1))} />
        <input type="month" aria-label="Bulan" className={`${fieldCls} sm:!w-48`} style={fieldStyle} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <IconButton icon="next" label="Bulan berikutnya" size={32} disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))} />
        <IconButton icon="last" label="Bulan ini" size={32} disabled={month === thisMonth} onClick={() => setMonth(thisMonth)} />
        <IconButton icon="generate" label="Generate Daily Man Hours" variant="add" onClick={() => setGenerating(true)} />
        <IconButton icon="settings" label="Setup Standar" variant="add" onClick={() => setSetup(true)} />
      </PageHead>

      <div className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-2" style={{ padding: `24px ${sidePadding}` }}>
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          <span>Organisasi</span>
          <select className={fieldCls} style={fieldStyle} value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">Semua</option>
            {data.orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <span>Total bulan ini</span>
          <p style={{ margin: 0, padding: '8px 0' }}><strong>{num(total)}</strong> jam, {pending.length} baris belum direview</p>
        </div>
      </div>

      <DetailView title="Daftar Man Hours" fields={fields} rows={rows} busy={data.busy} message={data.message}
        onAdd={addNew} addLabel="Tambah jam" isDirty={(r) => !isNew(r) && !!data.drafts[r.id]}
        onChange={(r, f, v) => (isNew(r) ? editNew(r.key, f, v) : data.edit(r, f, v))}
        empty={data.busy ? 'Memuat…' : 'Belum ada Man Hours pada bulan ini. Klik tombol +.'}
        tools={<IconButton icon="check" label={`Review semua (${pending.length})`} size={32} disabled={data.busy || !pending.length} onClick={() => setConfirming(true)} />}
        actions={(r) => (isNew(r) ? (
          <>
            <IconButton icon="save" label="Simpan" variant="add" size={32} disabled={data.busy} onClick={() => saveNew(r)} />
            <IconButton icon="trash" label="Batal" variant="remove" size={32} disabled={data.busy} onClick={() => dropNew(r.key)} />
          </>
        ) : (
          <>
            <IconButton icon="save" label="Simpan" variant="add" size={32} disabled={data.busy || !data.drafts[r.id]} onClick={() => data.saveRow(original(r))} />
            {!r.IsReviewed && <>
              <IconButton icon="check" label="Review" size={32} disabled={data.busy} onClick={() => setReviewId(r.id)} />
              <IconButton icon="trash" label="Hapus" variant="remove" size={32} disabled={data.busy} onClick={() => setRemoving(original(r))} />
            </>}
          </>
        ))} />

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
      <ConfirmModal
        isOpen={!!removing}
        title="Hapus Man Hours"
        message={removing ? `Man Hours ${toDisplayDate(removing.DateDoc)} ${removing.orgName} akan dinonaktifkan.` : ''}
        confirmLabel="Hapus"
        onCancel={() => setRemoving(null)}
        onConfirm={() => { const { id } = removing; setRemoving(null); data.removeRow(id); }}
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
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>
      {/* Tab manual tetap terpasang agar isian yang belum disimpan tidak hilang */}
      <div hidden={tab !== 'manual'} className="permit-page bg-slate-50 text-neutral-900" style={{ height: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}><ManualManHours /></div>
      {tab === 'equipment' && <EquipmentTemplateTab />}
      {tab === 'personnel' && <PersonnelTemplateTab />}
    </div>
  );
}
