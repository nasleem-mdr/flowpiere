import { useCallback, useEffect, useState } from 'react';
import { idempiereApi } from '@/api/idempiereApi';
import { fetchAll, fromApi, save, toApi } from '@/shared/api/recordApi';

const NUMBERS = ['Headcount', 'HoursPerPerson', 'OvertimeHours', 'AbsentHours', 'ManHours'];
const idOf = (v) => (v && typeof v === 'object' ? v.id : v);

const toRow = (r) => ({
  id: r.id,
  DateDoc: fromApi(r.DateDoc, 'date'),
  orgId: String(idOf(r.AD_Org_ID)),
  orgName: r.AD_Org_ID?.identifier,
  source: idOf(r.ManHourSource) || 'MN',
  IsReviewed: fromApi(r.IsReviewed, 'check'),
  reviewedBy: r.ReviewedBy_ID?.identifier,
  Description: r.Description || '',
  ...Object.fromEntries(NUMBERS.map((f) => [f, r[f] ?? ''])),
});

// Sama dengan MManHours.calculate() di org.nsoft.hse
export function totalHours(row) {
  const people = Number(row.Headcount) || 0;
  if (!people) return Number(row.ManHours) || 0;
  return Math.round((people * (Number(row.HoursPerPerson) || 0) + (Number(row.OvertimeHours) || 0) - (Number(row.AbsentHours) || 0)) * 100) / 100;
}

const body = (row) => ({
  Headcount: Number(row.Headcount) || 0,
  HoursPerPerson: Number(row.HoursPerPerson) || 0,
  OvertimeHours: Number(row.OvertimeHours) || 0,
  AbsentHours: Number(row.AbsentHours) || 0,
  ManHours: totalHours(row),
  Description: row.Description || null,
});

export default function useManHours(month) {
  const [rows, setRows] = useState([]);
  const [standards, setStandards] = useState([]);
  const [orgs, setOrgs] = useState([]);
  // Perubahan yang belum disimpan, dipisah per baris agar tidak hilang saat memuat ulang
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    const [year, m] = month.split('-').map(Number);
    const next = m === 12 ? `${year + 1}-01-01` : `${year}-${String(m + 1).padStart(2, '0')}-01`;
    const [hours, standard, org] = await Promise.all([
      fetchAll('hse_manhours', `$filter=IsActive eq true and DateDoc ge '${month}-01' and DateDoc lt '${next}'&$orderby=DateDoc desc`),
      fetchAll('hse_manhoursstandard', '$filter=IsActive eq true'),
      fetchAll('ad_org', '$filter=IsActive eq true and IsSummary eq false&$select=Name&$orderby=Name'),
    ]);
    setRows(hours.map(toRow));
    setStandards(standard.map(toRow));
    setOrgs(org.filter((o) => o.id > 0).map((o) => [String(o.id), o.Name]));
  }, [month]);

  useEffect(() => {
    setBusy(true);
    setMessage(null);
    load().catch((e) => setMessage({ error: true, text: e.message })).finally(() => setBusy(false));
  }, [load]);

  async function run(work, success) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await work();
      // Proses iDempiere mengembalikan ringkasannya sendiri sebagai teks
      setMessage({ text: typeof result === 'string' ? result : success });
      return true;
    } catch (e) {
      setMessage({ error: true, text: e.message });
      return false;
    } finally {
      await load().catch(() => {});
      setBusy(false);
    }
  }

  const edit = (row, field, value) => setDrafts((d) => ({ ...d, [row.id]: { ...d[row.id], [field]: value } }));
  const forget = (id) => setDrafts(({ [id]: _, ...rest }) => rest);
  const merged = (row) => ({ ...row, ...drafts[row.id] });

  const saveRow = (row, review, changes) => run(async () => {
    await save('hse_manhours', row.id, { ...body({ ...merged(row), ...changes }), ...(review !== undefined && { IsReviewed: review }) });
    forget(row.id);
  }, review ? 'Disimpan dan ditandai sudah direview.' : 'Tersimpan.');

  const reviewAll = (list) => {
    let done = 0;
    return run(async () => {
      try {
        for (const row of list) {
          await save('hse_manhours', row.id, { ...body(merged(row)), IsReviewed: true });
          forget(row.id);
          done += 1;
        }
      } catch (e) {
        throw new Error(`${done} dari ${list.length} direview. ${e.message}`);
      }
    }, `${list.length} baris direview.`);
  };

  const addRow = (form) => run(() => save('hse_manhours', null, {
    ...body(form), AD_Org_ID: Number(form.orgId), DateDoc: toApi(form.DateDoc, 'date'),
  }), 'Man Hours ditambahkan.');

  // Dinonaktifkan, bukan dihapus; daftar hanya memuat yang aktif
  const removeRow = (id) => run(async () => {
    await save('hse_manhours', id, { IsActive: false });
    forget(id);
  }, 'Man Hours dihapus.');

  const saveStandard = (form) => {
    const existing = standards.find((s) => s.orgId === form.orgId);
    const values = { Headcount: Number(form.Headcount), HoursPerPerson: Number(form.HoursPerPerson) };
    return run(() => save('hse_manhoursstandard', existing?.id, existing ? values : { ...values, AD_Org_ID: Number(form.orgId) }),
      'Angka standar tersimpan.');
  };

  // Menjalankan proses HSE_GenerateManHours di org.nsoft.hse
  const generate = (dateFrom, dateTo) => run(async () => {
    const result = await idempiereApi('/processes/hse_generatemanhours', {
      method: 'POST',
      body: JSON.stringify({ DateFrom: dateFrom, DateTo: dateTo }),
    });
    if (result?.isError) throw new Error(result.summary || 'Man Hours gagal dibuat.');
    return result?.summary;
  }, 'Man Hours dibuat.');

  return { rows, standards, orgs, drafts, busy, message, merged, edit, saveRow, reviewAll, addRow, removeRow, saveStandard, generate };
}
