import { idempiereApi, fkId } from '@/api/idempiereApi';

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

// bxservice membatasi 100 baris per request
export async function fetchAll(table, query) {
  const out = [];
  for (;;) {
    const res = await idempiereApi(`/models/${table}?${query}&$top=100&$skip=${out.length}`);
    out.push(...(res.records || []));
    if (!res.records?.length || out.length >= res['row-count']) return out;
  }
}
// Waktu dikirim apa adanya (jam dinding), 'Z' hanya format bxservice
export const toApi = (v, type) => !v ? null : type === 'date' ? `${v}T00:00:00Z` : type === 'datetime-local' ? `${v}:00Z` : v;
export const fromApi = (v, type) => type === 'check' ? v === true || v === 'Y'
  : type === 'equipment' || type === 'category' || type === 'source' ? fkId(v) ?? ''
  : type === 'date' ? (v || '').slice(0, 10) : type === 'datetime-local' ? (v || '').slice(0, 16) : (v ?? '');
export const save = (table, id, body) => idempiereApi(`/models/${table}${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
export const remove = (table, id) => idempiereApi(`/models/${table}/${id}`, { method: 'DELETE' });
export const getPermit = (id) => idempiereApi(`/models/hse_permit/${id}`);
export async function getRows(tab, permitId) {
  const { table, order, cols } = TABS[tab];
  const rows = await fetchAll(table, `$filter=HSE_Permit_ID eq ${permitId} and IsActive eq true&$orderby=${order}`);
  return rows.map((r) => ({ key: r.id, id: r.id, ...(tab === 'checklist' && { Description: r.Description ?? '' }), ...Object.fromEntries(cols.map(([f, , t]) => [f, fromApi(r[f], t)])) }));
}
export { fkId };
