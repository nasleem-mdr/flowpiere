import { idempiereApi } from '@/api/idempiereApi';
import { fetchAll } from '@/features/hse/shared/api/permitApi';
import { option } from '../utils/hseUtils';

export const latest = async (table, filter) => (await idempiereApi(`/models/${table}?${filter ? `$filter=${filter}&` : ''}$orderby=Created desc&$top=100`)).records.map(option);

export const activeList = async (table) =>
  (await fetchAll(table, '$filter=IsActive eq true&$select=Name&$orderby=Name')).map(option);
