import React from 'react';
import { LISTS } from '../hseForms';
import { inputCls } from '@/features/management/shared/utils/formUtils';
import { SOURCES, withCurrent } from '../utils/hseUtils';
import Field from './Field';

// Order, Project, dan Request berbagi satu kotak sesuai Rujukan/Sumber
export default function WorkReferenceFields({ form }) {
  const { fields, header, options, labels, source, open, change } = form;
  const renderField = (f) => (
    <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open} onChange={(v) => change(f[0], v)} />
  );
    const refColumn = fields.find(([f, , , , , show]) => SOURCES[f] && show(header))?.[0];
    return fields.map((f) => {
      const [name, label, type, , source] = f;
      if (type === 'status') return (
        <label key={name}>
          <span className="permit-label">{label}</span>
          <select className={inputCls} value={header[name] || 'DR'} disabled>
            {LISTS.statuses.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      );
      if (SOURCES[name]) {
        if (refColumn ? name !== refColumn : name !== 'C_Order_ID') return null;
        const list = withCurrent(options[source], header[name], labels[name]);
        return (
          <label key="reference">
            <span className="permit-label"><span className="permit-label-text">Order, Project, Request</span>{refColumn && <span className="text-rose-500"> *</span>}</span>
            <select className={inputCls} value={header[name] || ''} disabled={!open || !refColumn} onChange={(e) => change(name, e.target.value)}>
              <option value="">{refColumn ? `Pilih ${label}...` : 'Tidak perlu untuk sumber ini'}</option>
              {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        );
      }
      if (name === 'C_BPartner_ID') return (
        <Field key={name} field={f} values={header} options={{ partners: withCurrent(options.partners, header[name], labels[name]) }}
          value={header[name]} disabled={!open} onChange={(v) => change(name, v)} />
      );
      return renderField(f);
    });
}
