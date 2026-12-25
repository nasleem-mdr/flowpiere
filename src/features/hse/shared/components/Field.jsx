import React from 'react';
import { LISTS } from '../hseForms';
import { inputCls } from '../utils/hseUtils';

export default function Field({ field: [, label, type, req, source], values, options, disabled, onChange, value }) {
  const props = { className: inputCls, value: value ?? '', disabled, onChange: (e) => onChange(e.target.value) };
  const required = typeof req === 'function' ? req(values) : req;
  return (
    <label className={type === 'textarea' ? 'is-wide' : type === 'ref' ? 'permit-ref' : ''}>
      <span className="permit-label"><span className="permit-label-text">{label}</span>{required && <span className="text-rose-500"> *</span>}</span>
      {type === 'select' || type === 'ref'
        ? <select {...props}><option value="">Pilih...</option>{(LISTS[source] || options[source] || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        : type === 'textarea' ? <textarea rows={3} {...props} />
        : <input type={type} {...props} />}
    </label>
  );
}

