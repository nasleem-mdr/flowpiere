import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAllPages } from '@/api/fetchAllPages';

const path = (table, filter, order, extra = '') =>
  `/models/${table}?$filter=${encodeURIComponent(filter)}&$orderby=${order}${extra}`;

export const fetchList = (table, filter = 'IsActive eq true', order = 'Name') => fetchAllPages(path(table, filter, order));
export const getRequest = (id) => idempiereApi(`/models/r_request/${id}`);
export const saveRequest = (id, body) =>
  idempiereApi(`/models/r_request${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
export const getUpdates = (id) => fetchList('r_requestupdate', `R_Request_ID eq ${id}`, 'Created desc');

export async function searchRequests(text) {
  const q = text.trim().toLowerCase().replace(/'/g, "''");
  const filter = q ? `(contains(tolower(Summary),'${q}') or contains(tolower(DocumentNo),'${q}'))` : 'IsActive eq true';
  const res = await idempiereApi(path('r_request', filter, 'Created desc', '&$top=50'));
  return res.records || [];
}
// Lookup untuk tabel besar: cari di server, maksimal 20 hasil
export async function searchLookup(table, columns, text) {
  const q = text.trim().toLowerCase().replace(/'/g, "''");
  const match = columns.map((c) => `contains(tolower(${c}),'${q}')`).join(' or ');
  const res = await idempiereApi(path(table, `IsActive eq true and (${match})`, columns[0], '&$top=20'));
  return (res.records || []).map((r) => [r.id, columns.map((c) => r[c]).filter(Boolean).join(' - ')]);
}
export { fkId };
