import { useCallback, useEffect, useState } from 'react';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAll, save, remove } from '@/shared/api/recordApi';

// Sama dengan Dictionary.ROLES di org.nsoft.hse: nama parameter proses, nama responsible
export const RESPONSIBLES = [['Officer_Role_ID', 'HSE Officer'], ['Manager_Role_ID', 'HSE Manager'],
  ['Authorized_Role_ID', 'HSE Authorized Person'], ['QC_Role_ID', 'HSE QC Reviewer']];

const toRow = (r) => ({
  id: r.id, AD_Org_ID: String(fkId(r.AD_Org_ID) ?? 0), HSETable: fkId(r.HSETable) || '', ToStatus: fkId(r.ToStatus) || '',
  PermitType: fkId(r.PermitType) || '', AD_Role_ID: String(fkId(r.AD_Role_ID) ?? ''),
});

export default function useRoleSetup() {
  const [data, setData] = useState({ workflow: [], matrix: [], roles: [], orgs: [] });
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    const [workflow, matrix, roles, orgs] = await Promise.all([
      fetchAll('hse_workflowrole_v', '$orderby=Name'),
      fetchAll('hse_approvalmatrix', '$filter=IsActive eq true&$orderby=HSETable,ToStatus'),
      fetchAll('ad_role', '$filter=IsActive eq true&$select=Name&$orderby=Name'),
      fetchAll('ad_org', '$filter=IsActive eq true and IsSummary eq false&$select=Name&$orderby=Name'),
    ]);
    setData({
      workflow: workflow.map((r) => ({ name: r.Name, roleId: String(fkId(r.AD_Role_ID) ?? ''), users: r.AuthorizedUsers || '' })),
      matrix: matrix.map(toRow),
      roles: roles.map((r) => [String(r.id), r.Name]),
      orgs: orgs.filter((o) => o.id > 0).map((o) => [String(o.id), o.Name]),
    });
  }, []);

  const fail = (e) => setMessage({ error: true, text: e.message });
  useEffect(() => { load().catch(fail).finally(() => setBusy(false)); }, [load]);

  async function run(work, success) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await work();
      setMessage({ text: text || success });
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      await load().catch(() => {});
      setBusy(false);
    }
  }

  const setWorkflowRoles = (params) => run(async () => {
    const result = await idempiereApi('/processes/hse_setworkflowrole', { method: 'POST', body: JSON.stringify(params) });
    if (result?.isError) throw new Error(result.summary || 'Role workflow gagal disimpan');
    return result?.summary;
  }, 'Role workflow disimpan.');

  const saveMatrix = (row) => run(async () => {
    const body = { HSETable: row.HSETable, ToStatus: row.ToStatus, AD_Role_ID: Number(row.AD_Role_ID) };
    if (row.PermitType) body.PermitType = row.PermitType;
    // Mengosongkan Jenis Permit: buat baris baru lalu hapus yang lama, karena null bisa diabaikan REST
    const old = data.matrix.find((m) => m.id === row.id);
    const recreate = !!old?.PermitType && !row.PermitType;
    const id = recreate ? undefined : row.id;
    await save('hse_approvalmatrix', id, id ? body : { ...body, AD_Org_ID: Number(recreate ? old.AD_Org_ID : row.AD_Org_ID) });
    if (recreate) await remove('hse_approvalmatrix', row.id);
  }, 'Approval Matrix disimpan.');

  const deleteMatrix = (id) => run(() => remove('hse_approvalmatrix', id), 'Baris dihapus.');

  return { ...data, busy, message, setWorkflowRoles, saveMatrix, deleteMatrix };
}
