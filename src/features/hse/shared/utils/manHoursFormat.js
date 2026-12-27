export const today = () => new Date().toLocaleDateString('en-CA');
export const num = (v) => Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });
export const toDisplayDate = (iso) => iso.split('-').reverse().join('-');
