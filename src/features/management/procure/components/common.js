import { write } from '@/features/management/shared/utils/formUtils';

export const btn = 'permit-btn border border-slate-900 disabled:opacity-40';
export const dark = { background: '#171717', color: '#fff' };
export const body = (fields, values) => Object.fromEntries(Object.entries(write(fields, values)).filter(([, v]) => v !== null));
