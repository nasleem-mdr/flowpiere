import React, { useState } from 'react';
import '@/css/PermitContainer.css';
import '@/css/RiskSetup.css';
import '@/css/HseDashboard.css';
import '@/css/ManHours.css';
import '@/css/RoleSetup.css';
import RoleSetupTab from '../shared/components/RoleSetupTab';
import ConfirmModal from '../shared/components/ConfirmModal';
import IconButton from '../shared/components/IconButton';
import { fieldCls, fieldStyle } from '../shared/components/PermitHeaderForm';
import RiskMatrixDetail, { LEVELS, levelName } from '../shared/components/RiskMatrixDetail';
import useRiskSetup from '../shared/hooks/useRiskSetup';
import useFillHeight from '../shared/hooks/useFillHeight';

const actionCls = 'text-xs font-bold uppercase hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40';
// Warna dan radius ditulis sebagai style agar tidak ditimpa CSS global pada <button>
const actionStyle = { padding: '5px 9px', background: '#000000', color: '#ffffff', borderRadius: 4 };
const sidePadding = 'clamp(16px, 4vw, 56px)';

function RiskTab() {
  const data = useRiskSetup();
  const [org, setOrg] = useState('0');
  const [index, setIndex] = useState(0);
  // Isian yang belum disimpan, per organisasi + level, agar tidak hilang saat pindah record
  const [drafts, setDrafts] = useState({});
  const [size, setSize] = useState({ likelihood: 5, severity: 5 });
  const [confirming, setConfirming] = useState(false);
  const [pageRef, height] = useFillHeight();

  const level = LEVELS[index][0];
  const bands = data.bands.filter((b) => b.orgId === org);
  const cells = data.cells.filter((c) => c.orgId === org);
  const band = bands.find((b) => b.RiskLevel === level);
  const key = `${org}-${level}`;
  const saved = band || { RiskLevel: level, MinScore: '', MaxScore: '', IsAcceptable: false, RequiredAction: '' };
  const form = drafts[key] || saved;
  const change = (field, value) => setDrafts((d) => ({ ...d, [key]: { ...form, [field]: value } }));
  const dirty = !!drafts[key];
  const unsaved = Object.keys(drafts).length > 0;
  const validSize = [size.likelihood, size.severity].every((n) => Number.isInteger(Number(n)) && n >= 1 && n <= 10);

  const submit = async (e) => {
    e.preventDefault();
    if (await data.saveBand(org, form)) setDrafts(({ [key]: _, ...rest }) => rest);
  };

  const field = (name, props) => (
    <input {...props} className={fieldCls} style={fieldStyle} value={form[name]} disabled={data.busy} onChange={(e) => change(name, e.target.value)} />
  );

  return (
    <div ref={pageRef} className="permit-page rs-page bg-slate-50 text-neutral-900" style={{ height, overflowY: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}>
      <div className="border-2 border-cyan-300 bg-white">
        {/* Satu baris seperti IncidentPage: judul, navigasi, aksi */}
        <header className="rs-head flex flex-wrap items-center gap-3 border-b-2 border-cyan-300" style={{ padding: '12px 32px 12px 38px' }}>
          <div style={{ marginRight: 12 }}>
            <h1 style={{ margin: 0, fontSize: 16, fontWeight: 800, textTransform: 'uppercase' }}>Risk Setup</h1>
            <p style={{ margin: 0, fontSize: 12 }}>Rentang skor Risk Level dan Risk Matrix</p>
          </div>
          <div className="flex flex-1 flex-wrap items-center justify-center gap-2 text-xs">
              <IconButton icon="first" label="Record pertama" size={26} disabled={index === 0} onClick={() => setIndex(0)} />
              <IconButton icon="prev" label="Record sebelumnya" size={26} disabled={index === 0} onClick={() => setIndex(index - 1)} />
              <span className="tabular-nums">{index + 1}/{LEVELS.length}</span>
              <IconButton icon="next" label="Record berikutnya" size={26} disabled={index === LEVELS.length - 1} onClick={() => setIndex(index + 1)} />
              <IconButton icon="last" label="Record terakhir" size={26} disabled={index === LEVELS.length - 1} onClick={() => setIndex(LEVELS.length - 1)} />
            <select aria-label="Buka Risk Level" className={fieldCls} style={{ width: 160, padding: '4px 8px', fontSize: 11 }} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
              {LEVELS.map(([v, name], i) => <option key={v} value={i}>{name}{bands.some((b) => b.RiskLevel === v) ? '' : ' (belum dibuat)'}</option>)}
            </select>
          </div>
          <button type="submit" form="rs-header" className={`rs-action ${actionCls}`} style={actionStyle} disabled={data.busy || (!!band && !dirty)}>Simpan</button>
          <button type="button" className={`rs-action ${actionCls}`} style={actionStyle} disabled={data.busy || unsaved || !validSize || !data.bands.length}
            title={unsaved ? 'Simpan perubahan Risk Level dulu' : undefined} onClick={() => setConfirming(true)}>Generate Matrix</button>
        </header>

        {data.message && <div role="alert" className={`rounded-lg text-sm ${data.message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`} style={{ margin: '16px 24px 0', padding: 12 }}>{data.message.text}</div>}

        <form id="rs-header" onSubmit={submit} className="rs-form grid items-start gap-x-4 gap-y-3 sm:grid-cols-2" style={{ padding: `24px ${sidePadding}` }}>
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span>Organisasi</span>
            <select className={fieldCls} style={fieldStyle} value={org} onChange={(e) => setOrg(e.target.value)}>
              <option value="0">* (semua organisasi)</option>
              {data.orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span>Risk Level</span>
            <input className={fieldCls} style={fieldStyle} value={levelName[level]} readOnly />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span>Skor minimum<span className="text-rose-500"> *</span></span>
            {field('MinScore', { type: 'number', min: 1, step: 1, required: true })}
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            <span>Skor maksimum<span className="text-rose-500"> *</span></span>
            {field('MaxScore', { type: 'number', min: form.MinScore || 1, step: 1, required: true })}
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2">
            <span>Tindakan wajib</span>
            <textarea rows={3} maxLength={2000} className={fieldCls} style={fieldStyle} value={form.RequiredAction} disabled={data.busy} onChange={(e) => change('RequiredAction', e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-6 appearance-none rounded-full border-2 border-cyan-300 checked:bg-cyan-400" checked={form.IsAcceptable} disabled={data.busy} onChange={(e) => change('IsAcceptable', e.target.checked)} />
            Acceptable
          </label>
        </form>

        <RiskMatrixDetail level={level} cells={cells} bands={bands} busy={data.busy} size={size} setSize={setSize} onChange={data.setCellLevel} />
      </div>

      <ConfirmModal
        isOpen={confirming}
        title="Generate Matrix"
        message={`Matriks ${size.likelihood}×${size.severity} diisi dari rentang skor yang sudah disimpan, untuk semua organisasi yang punya Risk Level. Perubahan manual pada sel akan tertimpa.`}
        confirmLabel="Generate"
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); data.generate(Number(size.likelihood), Number(size.severity)); }}
      />
    </div>
  );
}

const TABS = [['risk', 'Risk Setup'], ['role', 'Role Setup']];

export default function RiskSetupPage() {
  const [tab, setTab] = useState('risk');
  return (
    <div className="rs-shell" style={{ height: '100%', overflowY: 'auto' }}>
      <nav className="mh-tabs" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>
      {/* Tab risk tetap terpasang agar isian yang belum disimpan tidak hilang */}
      <div hidden={tab !== 'risk'}><RiskTab /></div>
      {tab === 'role' && <RoleSetupTab />}
    </div>
  );
}
