import React from 'react';
import useHseDocument from '../hooks/useHseDocument';
import HseSheet from '../components/HseSheet';
import Field from '../components/Field';

export default function SeoPage() {
  const form = useHseDocument('seo');
  const { fields, header, options, open, change } = form;
  return (
    <HseSheet form={form}>
      {fields.map((f) => (
        <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open} onChange={(v) => change(f[0], v)} />
      ))}
    </HseSheet>
  );
}
