import React, { useState } from 'react';
import useTemplateCrud from '../hooks/useTemplateCrud';
import ConfirmModal from './ConfirmModal';
import IconButton from './IconButton';
import { fieldCls, fieldStyle } from './PermitHeaderForm';
import '@/css/PermitContainer.css';

const actionCls = 'min-w-28 text-sm uppercase hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40';
const actionStyle = { padding: '10px 20px', background: '#171717', color: '#ffffff', borderRadius: 8 };
const sidePadding = 'clamp(16px, 4vw, 56px)';

// Satu record per halaman seperti RiskSetupPage. children(record) = detail di bawah header
export default function TemplateRecordPage({ title, text, defaults, children, ...config }) {
  const { fields } = config;
  const data = useTemplateCrud(config);
  const [currentId, setCurrentId] = useState(null);
  // Isian belum disimpan, per record, agar tidak hilang saat pindah halaman
  const [drafts, setDrafts] = useState({});
  const [confirming, setConfirming] = useState(false);

  const { rows, busy } = data;
  const isNew = currentId === 'new' || !rows.length;
  const index = isNew ? -1 : Math.max(0, rows.findIndex((r) => r.id === currentId));
  const record = rows[index];
  const key = record?.id ?? 'new';
  const form = drafts[key] || record || defaults;
  const change = (f, v) => setDrafts((d) => ({ ...d, [key]: { ...form, [f]: v } }));
  const discard = () => setDrafts(({ [key]: _, ...rest }) => rest);
  const go = (i) => setCurrentId(rows[i].id);
  const last = rows.length - 1;

  const submit = async (e) => {
    e.preventDefault();
    const id = await data.saveRow(record?.id, form);
    if (id) { discard(); setCurrentId(id); }
  };

  const input = ([f, , type, required, options]) => {
    const props = { className: fieldCls, style: fieldStyle, required, disabled: busy };
    if (type === 'check') return <input type="checkbox" className="size-6 accent-cyan-500" checked={!!form[f]} disabled={busy} onChange={(e) => change(f, e.target.checked)} />;
    const value = form[f] ?? '';
    const onChange = (e) => change(f, e.target.value);
    if (type !== 'select') return <input {...props} type={type} value={value} onChange={onChange} />;
    return (
      <select {...props} value={value} onChange={onChange}>
        <option value="">Pilih...</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    );
  };

  return (
    <div className="permit-page bg-slate-50 text-neutral-900" style={{ height: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <div className="flex flex-wrap items-center justify-end gap-3 border-b-2 border-cyan-300" style={{ padding: `16px ${sidePadding}` }}>
          {/* margin lewat style: mr-auto tertimpa reset global * { margin: 0 } */}
          <div style={{ marginRight: 'auto' }}>
            <h1 className="text-xl font-bold uppercase" style={{ margin: 0 }}>{title}</h1>
            <p className="text-sm" style={{ margin: 0 }}>{text}</p>
          </div>
          <div className="flex items-center gap-2">
            <IconButton icon="first" label="Record pertama" size={32} disabled={!rows.length || index === 0} onClick={() => go(0)} />
            <IconButton icon="prev" label="Record sebelumnya" size={32} disabled={index <= 0} onClick={() => go(index - 1)} />
            <span className="text-sm tabular-nums">{isNew ? 'Baru' : `${index + 1}/${rows.length}`}</span>
            <IconButton icon="next" label="Record berikutnya" size={32} disabled={isNew || index === last} onClick={() => go(index + 1)} />
            <IconButton icon="last" label="Record terakhir" size={32} disabled={!rows.length || index === last} onClick={() => go(last)} />
            <IconButton icon="plus" label="Record baru" variant="add" size={32} disabled={busy || isNew} onClick={() => setCurrentId('new')} />
          </div>
          {rows.length > 0 && (
            <select aria-label={`Buka ${title}`} className={`${fieldCls} sm:!w-56`} style={fieldStyle} value={record?.id ?? ''} onChange={(e) => setCurrentId(e.target.value ? Number(e.target.value) : 'new')}>
              <option value="">Record baru</option>
              {rows.map((r) => <option key={r.id} value={r.id}>{r.Name}</option>)}
            </select>
          )}
          <button type="submit" form={config.table} className={actionCls} style={actionStyle} disabled={busy}>Simpan</button>
          <button type="button" className={actionCls} style={actionStyle} disabled={busy || !record} onClick={() => setConfirming(true)}>Hapus</button>
        </div>

        {data.message && <div role="alert" className={`rounded-lg text-sm ${data.message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`} style={{ margin: '16px 24px 0', padding: 12 }}>{data.message.text}</div>}

        <form id={config.table} onSubmit={submit} className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-2" style={{ padding: `24px ${sidePadding}` }}>
          {fields.map((field) => (
            <label key={field[0]} className="flex min-w-0 flex-col items-start gap-1 text-sm">
              <span>{field[1]}{field[3] && <span className="text-rose-500"> *</span>}</span>
              {input(field)}
            </label>
          ))}
        </form>

        {children?.(record)}
      </div>

      <ConfirmModal
        isOpen={confirming}
        title={`Hapus ${title}`}
        message={`${record?.Name} akan dinonaktifkan dan tidak tampil lagi.`}
        confirmLabel="Hapus"
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          setConfirming(false);
          if (await data.deactivate(record.id)) { discard(); setCurrentId(null); }
        }}
      />
    </div>
  );
}
