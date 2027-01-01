import { useCallback, useEffect, useState } from 'react';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { fetchAll, save } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';

const read = (fields, record) => Object.fromEntries(fields.map(([f, , type]) => {
  const v = record[f];
  if (type === 'check') return [f, v === true || v === 'Y'];
  if (type === 'date') return [f, v ? String(v).slice(0, 10) : ''];
  return [f, (type === 'select' ? fkId(v) : v) ?? ''];
}));

const write = (fields, values) => Object.fromEntries(fields.map(([f, , type]) => {
  const v = values[f];
  if (type === 'check') return [f, !!v];
  if (v === '' || v == null) return [f, null];
  return [f, type === 'number' || f === 'AD_User_ID' ? Number(v) : v];
}));

// parent = [kolom, id] untuk tabel anak, mis. unit alat milik satu Equipment Template
export default function useTemplateCrud({ table, fields, order, parent }) {
  const [column, parentId] = parent || [];
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const fail = (e) => setMessage({ error: true, text: e.message });

  const load = useCallback(async () => {
    const filter = `IsActive eq true${column ? ` and ${column} eq ${parentId}` : ''}`;
    const records = await fetchAll(table, `$filter=${filter}&$orderby=${order}`);
    setRows(records.map((r) => ({ id: r.id, ...read(fields, r) })));
  }, [table, fields, order, column, parentId]);

  useEffect(() => { load().catch(fail); }, [load]);

  async function submit(id, body, text) {
    setBusy(true); setMessage(null);
    try {
      const saved = await save(table, id, body);
      await load();
      setMessage({ text });
      return saved?.id ?? id;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    rows, busy, message,
    saveRow: (id, values) => {
      const body = write(fields, values);
      // Kolom kosong tidak dikirim saat membuat baru, agar default server berlaku
      if (!id) {
        Object.keys(body).forEach((k) => body[k] === null && delete body[k]);
        Object.assign(body, { AD_Org_ID: getLoginInfo().orgId }, column && { [column]: parentId });
      }
      return submit(id, body, 'Data disimpan.');
    },
    deactivate: (id) => submit(id, { IsActive: false }, 'Data dinonaktifkan.'),
  };
}
