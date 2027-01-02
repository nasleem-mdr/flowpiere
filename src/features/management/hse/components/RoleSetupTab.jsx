import React, { useState } from 'react';
import ConfirmModal from './ConfirmModal';
import useRoleSetup, { RESPONSIBLES } from '../hooks/useRoleSetup';
import IconButton from './IconButton';
import DetailView from './DetailView';
import PageHead, { sidePadding } from './PageHead';
import { fieldCls, fieldStyle } from './PermitHeaderForm';

const list = (s) => s.split(',').map((x) => x.split(':'));
const TABLES = list('HSE_Permit:Permit to Work,HSE_HIRA:HIRA,HSE_JSA:JSA,HSE_Incident:Incident,HSE_SEO:SEO,HSE_CAPA:CAPA');
const TYPES = list('HW:Hot Work,CW:Cold Work,WH:Work at Height,CS:Confined Space,EL:Electrical / LOTO,EX:Excavation,LF:Lifting Operation,GW:General Work');
const STATUSES = list('DR:Draft,IR:In Review,AP:Approved,OB:Obsolete,SB:Submitted,RV:Reviewed,AC:Active,SP:Suspended,EX:Expired,CR:Closure Review,CL:Closed,VO:Void,RP:Reported,AS:Assigned / Assessment,IN:Investigation,AO:Action Open,VF:Verification,IP:In Progress,PV:Pending Verification,OP:Open,RO:Reopened,MG:Awaiting HSE Manager,PA:Awaiting Approval');
const EMPTY = { AD_Org_ID: '0', HSETable: 'HSE_Permit', ToStatus: '', PermitType: '', AD_Role_ID: '' };

function Select({ label, options, empty, value, onChange, disabled }) {
  return (
    <select aria-label={label} className={fieldCls} style={fieldStyle} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export default function RoleSetupTab() {
  const data = useRoleSetup();
  const { busy, roles, orgs, matrix, workflow, message } = data;
  const [picked, setPicked] = useState({});
  // null = baris baru belum dibuka
  const [form, setForm] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [deleting, setDeleting] = useState(null);
  const orgOptions = [['0', '* (semua organisasi)'], ...orgs];
  const ready = (r) => r.HSETable && r.ToStatus && r.AD_Role_ID;

  const applyRoles = async () => {
    const params = Object.fromEntries(Object.entries(picked).filter(([, v]) => v).map(([k, v]) => [k, Number(v)]));
    if (await data.setWorkflowRoles(params)) setPicked({});
  };
  const add = async () => {
    if (await data.saveMatrix(form)) setForm(null);
  };
  const edit = (row, field, value) => setDrafts((d) => ({ ...d, [row.id]: { ...row, [field]: value } }));
  const update = async (row) => {
    if (await data.saveMatrix(row)) setDrafts(({ [row.id]: _, ...rest }) => rest);
  };

  const fields = [
    // Organisasi baris tersimpan tidak bisa diganti
    { name: 'AD_Org_ID', label: 'Organisasi', type: 'select', options: orgOptions, readOnly: (r) => !!r.id },
    { name: 'HSETable', label: 'Dokumen', type: 'select', options: TABLES, required: true },
    { name: 'ToStatus', label: 'Ke status', type: 'select', options: STATUSES, placeholder: 'Pilih...', required: true },
    { name: 'PermitType', label: 'Jenis permit', type: 'select', options: TYPES, placeholder: 'Semua', text: (r) => TYPES.find(([v]) => v === r.PermitType)?.[1] ?? 'Semua' },
    { name: 'AD_Role_ID', label: 'Role', type: 'select', options: roles, placeholder: 'Pilih...', required: true },
  ];
  const rows = [
    ...(form ? [{ ...form, key: 'new' }] : []),
    ...matrix.map((m) => ({ ...(drafts[m.id] || m), key: m.id })),
  ];
  const change = (row, field, value) => (row.id ? edit(row, field, value) : setForm((f) => ({ ...f, [field]: value })));

  const table = (heads, children) => (
    <div className="overflow-x-auto" style={{ padding: `12px ${sidePadding} 24px` }}>
      <table className="w-full text-sm" style={{ minWidth: 720 }}>
        <thead><tr>{heads.map((c) => <th key={c} className="p-1 text-left">{c}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );

  return (
    <div className="permit-page bg-slate-50 text-neutral-900" style={{ height: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <PageHead title="Role Setup" text="Role workflow dan Approval Matrix.">
          <IconButton icon="save" label="Set Role Workflow" variant="add" disabled={busy || !Object.values(picked).some(Boolean)} onClick={applyRoles} />
        </PageHead>

        {message && <p role="alert" className={`text-sm ${message.error ? 'text-rose-700' : 'text-emerald-700'}`} style={{ padding: `8px ${sidePadding} 0` }}>{message.text}</p>}

        {table(['Responsible', 'Role', 'User berwenang'], RESPONSIBLES.map(([param, name]) => {
          const current = workflow.find((w) => w.name === name);
          return (
            <tr key={param}>
              <td className="p-1">{name}</td>
              <td className="p-1"><Select label={name} empty="Belum diatur" options={roles} value={picked[param] ?? current?.roleId ?? ''} disabled={busy} onChange={(v) => setPicked((p) => ({ ...p, [param]: v }))} /></td>
              <td className="p-1">{current?.users || '-'}</td>
            </tr>
          );
        }))}

        <DetailView title="Approval Matrix" fields={fields} rows={rows} busy={busy} onChange={change}
          onAdd={() => { setForm((f) => f || EMPTY); return 'new'; }} addLabel="Tambah baris" isDirty={(r) => !!drafts[r.id]}
          empty="Belum ada baris Approval Matrix. Klik tombol +."
          actions={(row) => (
            <>
              <IconButton icon="save" label="Simpan" variant="add" size={32} disabled={busy || !ready(row) || (!!row.id && !drafts[row.id])}
                onClick={() => (row.id ? update(row) : add())} />
              <IconButton icon="trash" label={row.id ? 'Hapus' : 'Batal'} variant="remove" size={32} disabled={busy}
                onClick={() => (row.id ? setDeleting(row.id) : setForm(null))} />
            </>
          )} />
      </div>

      <ConfirmModal
        isOpen={!!deleting}
        title="Hapus baris"
        message="Pembatasan role pada baris ini akan dihapus."
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={() => { data.deleteMatrix(deleting); setDeleting(null); }}
      />
    </div>
  );
}
