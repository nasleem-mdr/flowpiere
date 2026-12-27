import React from 'react';
import { SECTIONS } from '../utils/requestFields';
import LookupField from './LookupField';

const inputCls = 'w-full min-w-0 rounded-md border border-cyan-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-2 focus:outline-neutral-900 disabled:bg-neutral-200 disabled:text-neutral-500';
const invalidCls = 'w-full min-w-0 rounded-md border border-rose-600 bg-rose-50 px-3 py-2 text-sm text-neutral-900';

export default function RequestFields({ values, labels, options, showMissing, busy, locked, change }) {
  const disabled = busy || locked;
  return SECTIONS.map(([title, fields]) => (
    <fieldset key={title} className="grid grid-cols-1 gap-4 border-t border-cyan-300 p-4 sm:grid-cols-2 lg:grid-cols-3">
      <legend className="px-2 text-sm font-semibold uppercase">{title}</legend>
      {fields.map(([f, label, type, source, req]) => {
        const invalid = showMissing && req && !String(values[f] || '').trim();
        const props = { className: invalid ? invalidCls : inputCls, disabled, value: values[f] ?? '', 'aria-invalid': invalid || undefined };
        // Nilai tersimpan yang tidak ada di daftar (mis. sudah nonaktif) tetap ditampilkan
        const list = type === 'select' ? options[source] : [];
        const missing = values[f] && !list.some(([v]) => v === values[f]);
        return (
          <div key={f} className={`flex min-w-0 flex-col gap-1 text-sm ${type === 'area' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
            <label className="flex flex-col gap-1">
              <span className={invalid ? 'font-semibold text-rose-600' : ''}>{label}{req && <span className="text-rose-600"> *</span>}</span>
              {type === 'select' ? (
                <select {...props} onChange={(e) => change(f, e.target.value)}>
                  <option value="">Pilih...</option>
                  {missing && <option value={values[f]}>{labels[f] || values[f]}</option>}
                  {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              ) : type === 'lookup' ? (
                <LookupField source={source} value={values[f]} label={labels[f]} disabled={disabled} className={inputCls} onChange={(v, l) => change(f, v, l)} />
              ) : type === 'area' ? (
                <textarea rows={3} maxLength={2000} {...props} onChange={(e) => change(f, e.target.value)} />
              ) : (
                <input type="date" {...props} onChange={(e) => change(f, e.target.value)} />
              )}
            </label>
            {invalid && <span className="text-xs text-rose-600">Wajib diisi</span>}
          </div>
        );
      })}
    </fieldset>
  ));
}
