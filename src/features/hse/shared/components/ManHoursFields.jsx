import React from 'react';

export function NumberInput({ label, ...props }) {
  return <label><span>{label}</span><input type="number" min="0" step="any" inputMode="decimal" {...props} /></label>;
}

export function OrgSelect({ orgs, ...props }) {
  return <label><span>Organisasi</span><select required {...props}><option value="">Pilih…</option>{orgs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;
}
