import { toApi, fromApi, fkId } from '@/features/hse/shared/api/permitApi';

export const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-slate-900 disabled:bg-slate-100 disabled:text-slate-500';
export const btn = 'permit-btn rounded-lg border border-slate-900 px-4 py-2 text-sm font-semibold disabled:opacity-40';
export const today = () => new Date().toLocaleDateString('en-CA');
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

export const read = (fields, record) => Object.fromEntries(fields.map(([f, , t]) =>
  [f, t === 'ref' || t === 'select' || t === 'status' ? fkId(record[f]) ?? '' : fromApi(record[f], t)]));
// Field tersembunyi tidak dikirim; server sendiri yang membersihkannya saat Source Type diganti
export const write = (fields, values) => Object.fromEntries(fields.filter(([, , t, , , show]) => t !== 'status' && (!show || show(values))).map(([f, , t, , source]) => {
  const v = values[f];
  if (t === 'check') return [f, !!v];
  if (t === 'ref' || t === 'number' || source === 'scale') return [f, v === '' || v == null ? null : Number(v)];
  return [f, toApi(v, t)];
}));
// Level residual yang ditentukan server (MJsaLine); null = user harus memilih Medium atau Low
export const fixedResidual = ({ InitialRisk, ControlMeasure }) => {
  if (!InitialRisk) return '';
  if (!ControlMeasure?.trim()) return InitialRisk;
  return InitialRisk === 'H' ? null : 'L';
};

export const missing = (fields, values) => fields.filter(([f, , , req, , show]) =>
  (!show || show(values)) && (typeof req === 'function' ? req(values) : req) && (values[f] === '' || values[f] == null)).map(([, label]) => label);

