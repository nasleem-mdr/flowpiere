import React from 'react';
import { inputCls } from '../utils/formUtils';

export default function Field({ field: [, label, type, req, source], values, options, disabled, onChange, value, lists = {}, addon }) {
  const props = { className: inputCls, value: value ?? '', disabled, onChange: (e) => onChange(e.target.value) };
  const required = typeof req === 'function' ? req(values) : req;
  if (type === 'check') {
    return (
      <label className="flex items-center gap-2 self-center text-sm">
        <input type="checkbox" className="size-5 accent-cyan-500" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
    );
  }
  const control = type === 'select' || type === 'ref'
    ? <select {...props}><option value="">Pilih...</option>{(lists[source] || options[source] || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    : type === 'textarea' ? <textarea rows={3} {...props} />
    : <input type={type} {...props} />;
  return (
    <label className={type === 'textarea' ? 'is-wide' : type === 'ref' ? 'permit-ref' : ''}>
      <span className="permit-label"><span className="permit-label-text">{label}</span>{required && <span className="text-rose-500"> *</span>}</span>
      {addon ? <span className="field-addon">{control}{addon}</span> : control}
    </label>
  );
}

