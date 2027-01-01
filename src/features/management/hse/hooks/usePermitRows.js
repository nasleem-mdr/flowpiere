import { useCallback, useState } from 'react';
import { TABS, getRows } from '../api/permitApi';
import { fetchAll, toApi, fromApi, save, remove } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';
import { DETAIL_TABS } from '../utils/permitFields';

const emptyRows = () => Object.fromEntries(Object.keys(DETAIL_TABS).map((k) => [k, []]));
const today = () => new Date().toLocaleDateString('en-CA');

async function getPersonnel(permitId) {
  const data = await fetchAll('hse_permitpersonnel', `$filter=HSE_Permit_ID eq ${Number(permitId)} and IsActive eq true&$orderby=SeqNo`);
  return data.map((r) => {
    const template = fkId(r.HSE_PersonnelTemplate_ID) ?? '';
    return {
      id: r.id, key: r.id, SeqNo: r.SeqNo, HSE_PersonnelTemplate_ID: template, hadTemplate: !!template, hadUser: fkId(r.AD_User_ID) != null,
      HSE_PersonnelDetail_ID: fkId(r.HSE_PersonnelDetail_ID) ?? '', CertificateExpiry: fromApi(r.CertificateExpiry, 'date'),
      Name: r.Name ?? '', PersonnelRole: r.PersonnelRole ?? '', CertificateNo: r.CertificateNo ?? '',
    };
  });
}

function personnelBody(row) {
  const body = { SeqNo: Number(row.SeqNo) };
  for (const f of ['Name', 'PersonnelRole', 'CertificateNo']) body[f] = toApi(row[f], 'text');
  if (row.HSE_PersonnelTemplate_ID) {
    body.HSE_PersonnelTemplate_ID = Number(row.HSE_PersonnelTemplate_ID); // server menyalin data dari master
    // Kosong = server memakai satu-satunya sertifikat aktif, atau meminta dipilih bila lebih dari satu
    if (row.HSE_PersonnelDetail_ID) body.HSE_PersonnelDetail_ID = Number(row.HSE_PersonnelDetail_ID);
  } else {
    body.CertificateExpiry = toApi(row.CertificateExpiry, 'date');
  }
  if (!row.HSE_PersonnelTemplate_ID && row.hadTemplate) {
    // Pindah ke isian manual: kosongkan data turunan master (-1 untuk lookup)
    Object.assign(body, { HSE_PersonnelTemplate_ID: -1, HSE_PersonnelDetail_ID: -1, CertificateName: null, CompanyName: null });
    if (row.hadUser) body.AD_User_ID = -1;
  }
  return body;
}

const tabBody = (cols, row) => Object.fromEntries(cols.flatMap(([f, , t]) => {
  // Source diisi server; item JSA hanya boleh dicentang atau diberi catatan
  if (t === 'source' || (row.ChecklistSource === 'JS' && !['IsChecked', 'Note'].includes(f))) return [];
  // Lookup: kirim id bila dipilih, -1 untuk melepas unit, lewati bila memang kosong
  if (t === 'equipment') return row[f] ? [[f, Number(row[f])]] : row.hadUnit ? [[f, -1]] : [];
  if (t === 'category') return row[f] ? [[f, Number(row[f])]] : row.hadCategory ? [[f, -1]] : [];
  return [[f, t === 'check' ? !!row[f] : t === 'number' ? Number(row[f]) : toApi(row[f], t)]];
}));

export default function usePermitRows() {
  const [rows, setRows] = useState(emptyRows);
  const [deleted, setDeleted] = useState([]);

  const loadRows = useCallback(async (permitId) => {
    setDeleted([]);
    if (!permitId) { setRows(emptyRows()); return; }
    const keys = Object.keys(TABS);
    const [personnel, ...others] = await Promise.all([getPersonnel(permitId), ...keys.map((k) => getRows(k, permitId))]);
    const tabs = Object.fromEntries(keys.map((k, i) => [k, others[i]]));
    tabs.equipment = tabs.equipment.map((r) => ({ ...r, hadUnit: !!r.HSE_Equipment_ID, hadCategory: !!r.HSE_EquipmentTemplate_ID }));
    setRows({ personnel, ...tabs });
  }, []);

  const patchRow = (tab, key, patch) => setRows((s) => ({ ...s, [tab]: s[tab].map((r) => r.key === key ? { ...r, ...patch, dirty: true } : r) }));

  const addRow = (tab) => setRows((s) => {
    const SeqNo = Math.max(0, ...s[tab].map((r) => Number(r.SeqNo))) + 10;
    const blank = tab === 'monitor' ? { DateTrx: `${today()}T${new Date().toTimeString().slice(0, 5)}`, Note: '' }
      : tab === 'personnel' ? { SeqNo, HSE_PersonnelTemplate_ID: '', HSE_PersonnelDetail_ID: '', CertificateExpiry: '', Name: '', PersonnelRole: '', CertificateNo: '' }
        : { SeqNo, Name: '' };
    return { ...s, [tab]: [...s[tab], { key: `new-${Date.now()}`, dirty: true, ...blank }] };
  });

  const dropRow = (tab, row) => {
    if (row.id) setDeleted((d) => [...d, { tab, id: row.id }]);
    setRows((s) => ({ ...s, [tab]: s[tab].filter((r) => r.key !== row.key) }));
  };

  async function saveRows(permitId, status, orgId, include) {
    for (const d of deleted.filter((x) => include(x.tab))) {
      await remove(DETAIL_TABS[d.tab].table, d.id);
      setDeleted((s) => s.filter((x) => x !== d));
    }
    for (const [key, { table, cols, open }] of Object.entries(DETAIL_TABS)) {
      if (!include(key) || !open.includes(status)) continue;
      for (const row of rows[key].filter((r) => r.dirty)) {
        const body = key === 'personnel' ? personnelBody(row) : tabBody(cols, row);
        if (!row.id) Object.assign(body, { HSE_Permit_ID: permitId, AD_Org_ID: orgId });
        await save(table, row.id, body);
      }
    }
  }

  return { rows, loadRows, saveRows, patchRow, addRow, dropRow };
}
