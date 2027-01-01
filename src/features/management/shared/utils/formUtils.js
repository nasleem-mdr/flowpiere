import { fkId } from '@/api/idempiereApi';
import { toApi, fromApi } from '@/shared/api/recordApi';

export const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-slate-900 disabled:bg-slate-100 disabled:text-slate-500';
export const today = () => new Date().toLocaleDateString('en-CA');
export const read = (fields, record) => Object.fromEntries(fields.map(([f, , t]) =>
  [f, t === 'ref' || t === 'select' || t === 'status' ? fkId(record[f]) ?? '' : fromApi(record[f], t)]));
// Field tersembunyi tidak dikirim; server sendiri yang membersihkannya saat Source Type diganti
export const write = (fields, values) => Object.fromEntries(fields.filter(([, , t, , , show]) => t !== 'status' && (!show || show(values))).map(([f, , t, , source]) => {
  const v = values[f];
  if (t === 'check') return [f, !!v];
  if (t === 'ref' || t === 'number' || source === 'scale') return [f, v === '' || v == null ? null : Number(v)];
  return [f, toApi(v, t)];
}));
