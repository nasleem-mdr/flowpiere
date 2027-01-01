import { idempiereApi, fkId } from '@/api/idempiereApi';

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
