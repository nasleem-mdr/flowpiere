import React, { useState } from 'react';
import ConfirmModal from './ConfirmModal';
import useRoleSetup, { RESPONSIBLES } from '../hooks/useRoleSetup';
import useFillHeight from '@/shared/hooks/useFillHeight';

const list = (s) => s.split(',').map((x) => x.split(':'));
const TABLES = list('HSE_Permit:Permit to Work,HSE_HIRA:HIRA,HSE_JSA:JSA,HSE_Incident:Incident,HSE_SEO:SEO,HSE_CAPA:CAPA');
const TYPES = list('HW:Hot Work,CW:Cold Work,WH:Work at Height,CS:Confined Space,EL:Electrical / LOTO,EX:Excavation,LF:Lifting Operation,GW:General Work');
const STATUSES = list('DR:Draft,IR:In Review,AP:Approved,OB:Obsolete,SB:Submitted,RV:Reviewed,AC:Active,SP:Suspended,EX:Expired,CR:Closure Review,CL:Closed,VO:Void,RP:Reported,AS:Assigned / Assessment,IN:Investigation,AO:Action Open,VF:Verification,IP:In Progress,PV:Pending Verification,OP:Open,RO:Reopened,MG:Awaiting HSE Manager,PA:Awaiting Approval');
const EMPTY = { AD_Org_ID: '0', HSETable: 'HSE_Permit', ToStatus: '', PermitType: '', AD_Role_ID: '' };

function Select({ label, options, empty, value, onChange, disabled }) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export default function RoleSetupTab() {
  const data = useRoleSetup();
  const { busy, roles, orgs, matrix, workflow, message } = data;
  const [picked, setPicked] = useState({});
  const [form, setForm] = useState(EMPTY);
  const [drafts, setDrafts] = useState({});
  const [deleting, setDeleting] = useState(null);
  const [pageRef, height] = useFillHeight();
  const orgOptions = [['0', '* (semua organisasi)'], ...orgs];
  const ready = (r) => r.HSETable && r.ToStatus && r.AD_Role_ID;

  const applyRoles = async () => {
    const params = Object.fromEntries(Object.entries(picked).filter(([, v]) => v).map(([k, v]) => [k, Number(v)]));
    if (await data.setWorkflowRoles(params)) setPicked({});
  };
  const add = async () => {
    if (await data.saveMatrix(form)) setForm(EMPTY);
  };
  const edit = (row, field, value) => setDrafts((d) => ({ ...d, [row.id]: { ...row, [field]: value } }));
  const update = async (row) => {
    if (await data.saveMatrix(row)) setDrafts(({ [row.id]: _, ...rest }) => rest);
  };

  const cells = (row, set) => (
    <>
      <td><Select label="Dokumen" options={TABLES} value={row.HSETable} disabled={busy} onChange={(v) => set('HSETable', v)} /></td>
      <td><Select label="Ke status" empty="Pilih..." options={STATUSES} value={row.ToStatus} disabled={busy} onChange={(v) => set('ToStatus', v)} /></td>
      <td><Select label="Jenis permit" empty="Semua" options={TYPES} value={row.PermitType} disabled={busy} onChange={(v) => set('PermitType', v)} /></td>
      <td><Select label="Role" empty="Pilih..." options={roles} value={row.AD_Role_ID} disabled={busy} onChange={(v) => set('AD_Role_ID', v)} /></td>
    </>
  );

  return (
    <div className="hsed mh-page" ref={pageRef} style={{ height }}>
      <header className="mh-top">
        <div className="mh-title">
          <h1>Role Setup</h1>
          <p>Role workflow dan Approval Matrix</p>
        </div>
        <div className="mh-top-actions">
          <button type="button" className="mh-btn is-dark" disabled={busy || !Object.values(picked).some(Boolean)} onClick={applyRoles}>Set Role Workflow</button>
        </div>
      </header>

      {message && <p role="alert" className={message.error ? 'hsed-alert' : 'mh-ok'}>{message.text}</p>}

      <div className="rl-section">
        <table>
          <thead><tr><th>Responsible</th><th>Role</th><th>User berwenang</th></tr></thead>
          <tbody>
            {RESPONSIBLES.map(([param, name]) => {
              const current = workflow.find((w) => w.name === name);
              return (
                <tr key={param}>
                  <td>{name}</td>
                  <td><Select label={name} empty="Belum diatur" options={roles} value={picked[param] ?? current?.roleId ?? ''} disabled={busy} onChange={(v) => setPicked((p) => ({ ...p, [param]: v }))} /></td>
                  <td>{current?.users || '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rl-section">
        <h2>Approval Matrix</h2>
        <table>
          <thead><tr><th>Organisasi</th><th>Dokumen</th><th>Ke status</th><th>Jenis permit</th><th>Role</th><th>Aksi</th></tr></thead>
          <tbody>
            <tr>
              <td><Select label="Organisasi" options={orgOptions} value={form.AD_Org_ID} disabled={busy} onChange={(v) => setForm((f) => ({ ...f, AD_Org_ID: v }))} /></td>
              {cells(form, (field, v) => setForm((f) => ({ ...f, [field]: v })))}
              <td><button type="button" className="mh-btn" disabled={busy || !ready(form)} onClick={add}>Tambah</button></td>
            </tr>
            {matrix.map((original) => {
              const row = drafts[original.id] || original;
              return (
                <tr key={row.id}>
                  <td>{orgOptions.find(([v]) => v === row.AD_Org_ID)?.[1] ?? row.AD_Org_ID}</td>
                  {cells(row, (field, v) => edit(row, field, v))}
                  <td className="rl-actions">
                    <button type="button" className="mh-btn" disabled={busy || !drafts[row.id] || !ready(row)} onClick={() => update(row)}>Simpan</button>
                    <button type="button" className="mh-btn is-plain" disabled={busy} onClick={() => setDeleting(row.id)}>Hapus</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!busy && !matrix.length && <p className="hsed-empty">Belum ada baris Approval Matrix.</p>}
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
