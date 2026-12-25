import React from 'react';
import { HEADER, AFTER_SUBMIT } from '@/features/hse/shared/utils/permitFields';

export const fieldCls = 'w-full min-w-0 rounded-md border border-cyan-300 bg-neutral-100 text-sm focus:outline-2 focus:outline-neutral-900 disabled:text-neutral-500';
export const fieldStyle = { padding: '8px 12px' };

export default function PermitHeaderForm({ header, options, headerOpen, closureOpen, change }) {
  return (
    <section className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4" style={{ padding: '24px clamp(16px, 4vw, 56px)' }}>
      {HEADER.map(([f, label, type, req, source, span = '']) => {
        const disabled = f === 'IsApproved' || !(headerOpen || (closureOpen && AFTER_SUBMIT.includes(f)));
        if (type === 'check') {
          return (
            <label key={f} className="flex items-center gap-2 self-center text-sm">
              <input type="checkbox" className="size-6 appearance-none rounded-full border-2 border-cyan-300 checked:bg-cyan-400" checked={!!header[f]} disabled={disabled} onChange={(e) => change(f, e.target.checked)} />
              {label}
            </label>
          );
        }
        const props = { className: fieldCls, style: fieldStyle, value: header[f] ?? '', disabled, onChange: (e) => change(f, e.target.value) };
        return (
          <label key={f} className={`flex min-w-0 flex-col gap-1 text-sm ${span}`}>
            <span>{label}{req && <span className="text-rose-500"> *</span>}</span>
            {type === 'select' ? <select {...props}><option value="">Pilih...</option>{options[source].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              : type === 'area' ? <textarea rows={4} {...props} />
                : <input type={type} {...props} />}
          </label>
        );
      })}
    </section>
  );
}
