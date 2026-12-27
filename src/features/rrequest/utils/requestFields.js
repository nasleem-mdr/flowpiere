import { fkId } from '../api/requestApi';

export const PRIORITIES = [['1', 'Urgent'], ['3', 'High'], ['5', 'Medium'], ['7', 'Low'], ['9', 'Minor']];
export const CONFIDENTIAL = [['A', 'Publik'], ['C', 'Rahasia Partner'], ['I', 'Internal'], ['P', 'Pribadi']];

// [kolom, label, tipe, sumber opsi / lookup, wajib]
export const SECTIONS = [
  ['Request', [
    ['R_RequestType_ID', 'Tipe Request', 'select', 'types', true],
    ['R_Status_ID', 'Status', 'select', 'statuses'],
    ['PriorityUser', 'Prioritas', 'select', 'priorities', true],
    ['SalesRep_ID', 'Penanggung jawab', 'select', 'users', true],
    ['Summary', 'Ringkasan', 'area', null, true],
    ['ConfidentialType', 'Kerahasiaan', 'select', 'confidential', true],
    ['R_Category_ID', 'Kategori', 'select', 'categories'],
    ['R_Group_ID', 'Grup', 'select', 'groups'],
    ['R_Resolution_ID', 'Resolusi', 'select', 'resolutions'],
  ]],
  ['Referensi', [
    ['C_BPartner_ID', 'Business Partner', 'lookup', ['c_bpartner', ['Name', 'Value']]],
    ['AD_User_ID', 'Kontak', 'select', 'contacts'],
    ['C_Project_ID', 'Project', 'lookup', ['c_project', ['Name', 'Value']]],
    ['C_Order_ID', 'Order', 'lookup', ['c_order', ['DocumentNo']]],
    ['M_Product_ID', 'Produk', 'lookup', ['m_product', ['Name', 'Value']]],
    ['C_Activity_ID', 'Activity', 'select', 'activities'],
  ]],
  ['Jadwal dan tindak lanjut', [
    ['DateNextAction', 'Tindakan berikutnya', 'date'],
    ['DateStartPlan', 'Rencana mulai', 'date'],
    ['DateCompletePlan', 'Rencana selesai', 'date'],
    ['Result', 'Hasil / catatan tindak lanjut', 'area'],
  ]],
];
export const FIELDS = SECTIONS.flatMap(([, fields]) => fields);

export function fromRecord(record) {
  const values = {};
  const labels = {};
  FIELDS.forEach(([f, , type]) => {
    const v = record[f];
    values[f] = type === 'date' ? (v || '').slice(0, 10) : String(fkId(v) ?? '');
    if (v?.identifier) labels[f] = v.identifier;
  });
  return { values, labels };
}

// Hanya kolom yang berubah yang dikirim, supaya jam pada tanggal lama tidak terpotong
export function toBody(values, original) {
  const body = {};
  FIELDS.forEach(([f, , type]) => {
    const v = values[f] ?? '';
    if (v === (original[f] ?? '')) return;
    if (!v) { if (f !== 'R_Status_ID') body[f] = null; return; }
    body[f] = type === 'date' ? `${v}T00:00:00Z` : f.endsWith('_ID') ? Number(v) : v;
  });
  if (body.PriorityUser) body.Priority = body.PriorityUser;
  if (body.ConfidentialType) body.ConfidentialTypeEntry = body.ConfidentialType;
  return body;
}
