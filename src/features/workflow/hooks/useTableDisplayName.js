// hooks/useTableDisplayName.js
// Ubah nama tabel DB (C_Order) menjadi nama tampilan (Order) dari AD_Table.Name.
import { useState, useEffect } from 'react';
import { idempiereApi } from '@/api/idempiereApi';

const cache = new Map(); // key: ad_table_id → Name

// Fallback kalau request gagal: C_Order → "Order", M_InOut → "In Out"
export function fallbackTableLabel(tableName) {
  if (!tableName) return '';
  return tableName
    .replace(/^[A-Za-z]{1,3}_/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function useTableDisplayName(activity) {
  const tableId = activity?.ad_table_id;
  const tableName = activity?.['table-name'];
  const fallback = fallbackTableLabel(tableName);

  const [label, setLabel] = useState(() => cache.get(tableId) || fallback);

  useEffect(() => {
    if (!tableId) { setLabel(fallback); return; }
    if (cache.has(tableId)) { setLabel(cache.get(tableId)); return; }

    let cancelled = false;
    setLabel(fallback); // tampilkan fallback dulu agar tidak berkedip kosong
    (async () => {
      try {
        const res = await idempiereApi(`/models/ad_table/${tableId}?$select=Name`);
        if (res?.Name) {
          cache.set(tableId, res.Name);
          if (!cancelled) setLabel(res.Name);
        }
      } catch (err) {
        console.warn('[useTableDisplayName] gagal ambil AD_Table.Name:', err);
      }
    })();
    return () => { cancelled = true; };
  }, [tableId, fallback]);

  return label;
}