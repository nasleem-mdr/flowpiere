import { today } from '../../shared/utils/formUtils';

export const btn = 'permit-btn rounded-lg border border-slate-900 px-4 py-2 text-sm font-semibold disabled:opacity-40';
export const now = () => `${today()}T${new Date().toTimeString().slice(0, 5)}`;
export const option = (r) => [r.id, [r.DocumentNo, r.Name || r.Description || r.Summary].filter(Boolean).join(' - ')];
// Sumber auto fill, sama dengan MWorkReference.sourceData di org.nsoft.hse
export const SOURCES = {
  C_Order_ID: ['c_order', 'Description'],
  C_Project_ID: ['c_project', 'Description'],
  R_Request_ID: ['r_request', 'Summary'],
};
// Nilai tersimpan tetap tampil walau tidak masuk daftar pilihan (mis. di luar 100 terbaru)
export const withCurrent = (list = [], value, label) =>
  !value || list.some(([v]) => String(v) === String(value)) ? list : [[value, label || `#${value}`], ...list];

// Level residual yang ditentukan server (MJsaLine); null = user harus memilih Medium atau Low
export const fixedResidual = ({ InitialRisk, ControlMeasure }) => {
  if (!InitialRisk) return '';
  if (!ControlMeasure?.trim()) return InitialRisk;
  return InitialRisk === 'H' ? null : 'L';
};

export const missing = (fields, values) => fields.filter(([f, , , req, , show]) =>
  (!show || show(values)) && (typeof req === 'function' ? req(values) : req) && (values[f] === '' || values[f] == null)).map(([, label]) => label);

