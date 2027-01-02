import React, { useState } from 'react';
import '@/css/PermitContainer.css';
import '@/css/RiskSetup.css';
import '@/css/ManHours.css';
import RoleSetupTab from '../components/RoleSetupTab';
import ConfirmModal from '../components/ConfirmModal';
import IconButton from '../components/IconButton';
import PageHead, { sidePadding } from '../components/PageHead';
import { fieldCls, fieldStyle } from '../components/PermitHeaderForm';
import RiskMatrixDetail, { LEVELS, levelName } from '../components/RiskMatrixDetail';
import useRiskSetup from '../hooks/useRiskSetup';

function RiskTab() {
  const data = useRiskSetup();
  const [org, setOrg] = useState('0');
  const [index, setIndex] = useState(0);
  // Isian yang belum disimpan, per organisasi + level, agar tidak hilang saat pindah record
  const [drafts, setDrafts] = useState({});
  const [size, setSize] = useState({ likelihood: 5, severity: 5 });
  const [confirming, setConfirming] = useState(false);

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
    <div className="permit-page rs-page bg-slate-50 text-neutral-900" style={{ height: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <PageHead title="Risk Setup" text="Rentang skor Risk Level dan Risk Matrix.">
          <IconButton icon="first" label="Record pertama" size={32} disabled={index === 0} onClick={() => setIndex(0)} />
          <IconButton icon="prev" label="Record sebelumnya" size={32} disabled={index === 0} onClick={() => setIndex(index - 1)} />
          <select aria-label="Buka Risk Level" className={`${fieldCls} sm:!w-56`} style={fieldStyle} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
            {LEVELS.map(([v, name], i) => <option key={v} value={i}>{name}{bands.some((b) => b.RiskLevel === v) ? '' : ' (belum dibuat)'}</option>)}
          </select>
          <IconButton icon="next" label="Record berikutnya" size={32} disabled={index === LEVELS.length - 1} onClick={() => setIndex(index + 1)} />
          <IconButton icon="last" label="Record terakhir" size={32} disabled={index === LEVELS.length - 1} onClick={() => setIndex(LEVELS.length - 1)} />
          <IconButton icon="save" label="Simpan" variant="add" type="submit" form="rs-header" disabled={data.busy || (!!band && !dirty)} />
          <IconButton icon="generate" label={unsaved ? 'Simpan perubahan Risk Level dulu' : 'Generate Matrix'} variant="add"
            disabled={data.busy || unsaved || !validSize || !data.bands.length} onClick={() => setConfirming(true)} />
        </PageHead>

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
