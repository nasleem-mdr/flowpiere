import React, { useState } from 'react';
import useTemplateCrud from '../hooks/useTemplateCrud';
import ConfirmModal from './ConfirmModal';
import { fieldCls, fieldStyle } from './PermitHeaderForm';

const buttonStyle = { padding: '8px 16px', borderRadius: 4, border: '1px solid #22d3ee' };
const sidePadding = 'clamp(16px, 4vw, 56px)';

// Detail diisi langsung pada baris daftar, tanpa form terpisah (unit alat & sertifikat personil)
export default function TemplateLines({ table, parent, fields, order, defaults, title, noun, nameOf, validate, minWidth = 1100 }) {
  const data = useTemplateCrud({ table, fields, order, parent });
  const [drafts, setDrafts] = useState({});
  const [news, setNews] = useState([]);
  const [removing, setRemoving] = useState(null);

  const add = () => setNews((n) => [...n, { key: `new-${Date.now()}`, ...defaults }]);
  const lines = [...data.rows.map((r) => ({ ...r, key: r.id })), ...news];
  const change = (line, f, v) => setDrafts((d) => ({ ...d, [line.key]: { ...line, ...d[line.key], [f]: v } }));
  const forget = (key) => {
    setDrafts(({ [key]: _, ...rest }) => rest);
    setNews((n) => n.filter((x) => x.key !== key));
  };
  const save = async (line) => {
    const missing = fields.filter(([f, , type, required]) => required && type !== 'check' && !line[f]);
    if (missing.length) return window.alert(`Lengkapi dulu: ${missing.map((f) => f[1]).join(', ')}`);
    const invalid = validate?.(line);
    if (invalid) return window.alert(invalid);
    if (await data.saveRow(line.id, line)) forget(line.key);
    return null;
  };

  return (
    <section>
      <div className="flex items-center justify-between gap-3 border-y-2 border-cyan-300" style={{ padding: `10px ${sidePadding}` }}>
        <span className="text-sm font-bold uppercase" style={{ padding: '8px 2px', borderBottom: '4px solid #22d3ee' }}>{title}</span>
        <button type="button" className="text-sm uppercase" style={{ ...buttonStyle, background: '#0ff', minWidth: 128 }} disabled={data.busy} onClick={add}>Tambah</button>
      </div>
      {data.message && <p role="alert" className={`text-sm ${data.message.error ? 'text-rose-700' : 'text-emerald-700'}`} style={{ padding: `8px ${sidePadding} 0` }}>{data.message.text}</p>}
      <div className="overflow-x-auto" style={{ padding: `12px ${sidePadding} 24px` }}>
        <table className="w-full text-sm" style={{ minWidth }}>
          <thead><tr>{fields.map(([f, label]) => <th key={f} className="p-1 text-left">{label}</th>)}<th className="p-1 text-left">Aksi</th></tr></thead>
          <tbody>
            {lines.map((original) => {
              const line = drafts[original.key] || original;
              return (
                <tr key={original.key}>
                  {fields.map(([f, label, type]) => (
                    <td key={f} className="p-1">
                      {type === 'check'
                        ? <input type="checkbox" aria-label={label} className="size-5 accent-cyan-500" checked={!!line[f]} disabled={data.busy} onChange={(e) => change(original, f, e.target.checked)} />
                        : <input type={type} aria-label={label} className={fieldCls} style={fieldStyle} value={line[f] ?? ''} disabled={data.busy} onChange={(e) => change(original, f, e.target.value)} />}
                    </td>
                  ))}
                  <td className="whitespace-nowrap p-1">
                    <button type="button" className="mr-2 text-xs uppercase disabled:opacity-40" style={{ ...buttonStyle, background: '#0ff' }} disabled={data.busy || (!!original.id && !drafts[original.key])} onClick={() => save(line)}>Simpan</button>
                    <button type="button" className="text-xs uppercase" style={{ ...buttonStyle, background: '#171717', borderColor: '#171717', color: '#fff' }} disabled={data.busy} onClick={() => (original.id ? setRemoving(original) : forget(original.key))}>Hapus</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!lines.length && <p className="p-6 text-center text-neutral-500">Belum ada {noun}. Klik Tambah.</p>}
      </div>
      <ConfirmModal
        isOpen={!!removing}
        title={`Hapus ${noun}`}
        message={`${removing ? nameOf(removing) : ''} akan dinonaktifkan dan tidak tampil lagi.`}
        confirmLabel="Hapus"
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const { id } = removing;
          setRemoving(null);
          if (await data.deactivate(id)) forget(id);
        }}
      />
    </section>
  );
}
