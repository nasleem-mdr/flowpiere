import { idempiereApi } from '@/api/idempiereApi';
import { fetchAll, fromApi } from '@/shared/api/recordApi';

export const PERMIT_TYPES = { HW: 'Hot Work', CW: 'Cold Work', WH: 'Work at Height', CS: 'Confined Space', EL: 'Electrical / LOTO', EX: 'Excavation', LF: 'Lifting Operation', GW: 'General Work' };
export const STATUS = { DR: 'Draft', SB: 'Menunggu Review HSE', RV: 'Menunggu Authorized Person', AC: 'Active', SP: 'Suspended', EX: 'Expired', CR: 'Closure Review', CL: 'Closed' };
export const TABS = {
  equipment: { table: 'hse_permitequipment', label: 'Equipment', open: ['DR', 'SB'], order: 'SeqNo',
    cols: [['SeqNo', 'No', 'number'], ['HSE_EquipmentTemplate_ID', 'Kategori', 'category'], ['HSE_Equipment_ID', 'Unit alat', 'equipment'], ['Name', 'Jenis / nama alat', 'text'], ['IsCertificateRequired', 'Wajib sertifikat', 'check'], ['CertificateNo', 'No. sertifikat', 'text'], ['CertificateExpiry', 'Berlaku sampai', 'date'], ['IsCertified', 'Bersertifikat', 'check']] },
  checklist: { table: 'hse_permitline', label: 'Checklist', open: ['DR', 'SB'], order: 'SeqNo',
    cols: [['SeqNo', 'No', 'number'], ['Name', 'Item keselamatan', 'text'], ['IsMandatory', 'Wajib', 'check'], ['IsChecked', 'Sudah dicek', 'check'], ['Note', 'Catatan', 'text'], ['ChecklistSource', 'Sumber', 'source']] },
  monitor: { table: 'hse_permitmonitor', label: 'Monitor', open: ['AC', 'SP', 'EX', 'CR'], order: 'DateTrx', noDelete: true,
    cols: [['DateTrx', 'Waktu', 'datetime-local'], ['Note', 'Catatan pemantauan', 'text']] },
};

export const getPermit = (id) => idempiereApi(`/models/hse_permit/${id}`);
export async function getRows(tab, permitId) {
  const { table, order, cols } = TABS[tab];
  const rows = await fetchAll(table, `$filter=HSE_Permit_ID eq ${permitId} and IsActive eq true&$orderby=${order}`);
  return rows.map((r) => ({ key: r.id, id: r.id, ...(tab === 'checklist' && { Description: r.Description ?? '' }), ...Object.fromEntries(cols.map(([f, , t]) => [f, fromApi(r[f], t)])) }));
}
