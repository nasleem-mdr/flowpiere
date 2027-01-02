import React, { useState } from 'react';
import IconButton from './IconButton';
import { SectionBar, sidePadding } from './PageHead';
import { fieldCls, fieldStyle } from './PermitHeaderForm';

const isReadOnly = (f, row) => (typeof f.readOnly === 'function' ? f.readOnly(row) : !!f.readOnly);

// Teks satu sel pada mode Table
function display(f, row) {
  if (f.text) return f.text(row);
  const v = row[f.name];
  if (f.type === 'check') return v === true || v === 'Y' ? '✓' : '';
  if (v == null || v === '') return '';
  if (f.type === 'select') return f.options.find(([k]) => String(k) === String(v))?.[1] ?? v;
  if (f.type === 'number') return Number(v).toLocaleString('id-ID');
  return v;
}

const toggleStyle = (on) => ({ padding: '6px 14px', border: 0, background: on ? '#cffafe' : '#ffffff' });

// Detail ala fitur procure: Table (daftar, klik baris) atau Grid (form satu record).
// rows wajib punya `key`. onAdd() mengembalikan key baris baru. `body` mengganti isi tanpa toggle.
export default function DetailView({ title, rows, fields, onChange, actions, onAdd, addLabel, tools, isDirty, busy, empty, message, body }) {
  const [view, setView] = useState('table');
  const [selected, setSelected] = useState(null);
  const index = rows.findIndex((r) => r.key === selected);
  const row = rows[index];
  // Baris hilang (dihapus, dibatalkan, atau baru saja disimpan) kembali ke Table
  const grid = view === 'grid' && !!row;

  const open = (key) => { setSelected(key); setView('grid'); };
  const showGrid = () => open(row ? row.key : rows[0]?.key);

  const input = (f) => {
    if (isReadOnly(f, row)) return <input className={fieldCls} style={fieldStyle} value={display(f, row)} readOnly disabled />;
    const set = (v) => onChange(row, f.name, v);
    if (f.type === 'check') {
      return <input type="checkbox" className="size-6 accent-cyan-500" checked={!!row[f.name]} disabled={busy} onChange={(e) => set(e.target.checked)} />;
    }
    const props = { className: fieldCls, style: fieldStyle, value: row[f.name] ?? '', disabled: busy, required: f.required, onChange: (e) => set(e.target.value) };
    if (f.type === 'select') {
      return (
        <select {...props}>
          {f.placeholder !== undefined && <option value="">{f.placeholder}</option>}
          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      );
    }
    return <input {...props} {...f.props} type={f.type} />;
  };

  return (
    <section>
      <SectionBar title={title}>
        {tools}
        {onAdd && <IconButton icon="plus" label={addLabel} variant="add" size={32} disabled={busy} onClick={() => open(onAdd())} />}
        {!body && (
          <span role="group" aria-label="Mode tampilan" className="inline-flex overflow-hidden rounded border border-cyan-300 text-sm">
            <button type="button" aria-pressed={grid} disabled={!rows.length} style={toggleStyle(grid)} onClick={showGrid}>Grid</button>
            <button type="button" aria-pressed={!grid} style={toggleStyle(!grid)} onClick={() => setView('table')}>Table</button>
          </span>
        )}
      </SectionBar>

      {message && <p role="alert" className={`text-sm ${message.error ? 'text-rose-700' : 'text-emerald-700'}`} style={{ padding: `8px ${sidePadding} 0` }}>{message.text}</p>}

      <div style={{ padding: `12px ${sidePadding} 24px` }}>
        {body}
        {!body && !grid && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr>{fields.map((f) => <th key={f.name} className="whitespace-nowrap p-2 text-left">{f.label}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} tabIndex={0} className={`cursor-pointer border-t border-slate-200 hover:bg-cyan-50 ${r.key === selected ? 'bg-cyan-50' : ''}`}
                      onClick={() => open(r.key)} onKeyDown={(e) => e.key === 'Enter' && open(r.key)}>
                      {fields.map((f, i) => (
                        <td key={f.name} className={`p-2 ${f.type === 'number' ? 'text-right tabular-nums' : ''}`}>
                          {i === 0 && isDirty?.(r) && <span title="Belum disimpan" className="text-rose-600">● </span>}
                          {display(f, r)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={fields.length} className="p-6 text-center text-neutral-500">{empty}</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-neutral-500" style={{ margin: '8px 0 0' }}>{rows.length} record</p>
          </>
        )}
        {!body && grid && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: 12 }}>
              <div className="flex items-center gap-2 text-sm">
                <IconButton icon="prev" label="Record sebelumnya" size={32} disabled={index <= 0} onClick={() => setSelected(rows[index - 1].key)} />
                <span className="tabular-nums">{index + 1} / {rows.length}</span>
                <IconButton icon="next" label="Record berikutnya" size={32} disabled={index === rows.length - 1} onClick={() => setSelected(rows[index + 1].key)} />
              </div>
              <div className="flex items-center gap-2">{actions?.(row)}</div>
            </div>
            <div className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-2">
              {fields.map((f) => (
                <label key={f.name} className="flex min-w-0 flex-col items-start gap-1 text-sm">
                  <span>{f.label}{f.required && <span className="text-rose-500"> *</span>}</span>
                  {input(f)}
                </label>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
