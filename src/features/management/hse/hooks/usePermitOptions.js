import { useEffect, useState } from 'react';
import { PERMIT_TYPES } from '../api/permitApi';
import { fetchAll } from '@/shared/api/recordApi';

const option = (r) => [r.id, [r.DocumentNo, r.Name || r.Description].filter(Boolean).join(' - ')];
const ACTIVE = '$filter=IsActive eq true';

export default function usePermitOptions(id, onError) {
  const [options, setOptions] = useState({ types: Object.entries(PERMIT_TYPES), users: [], partners: [], refs: [], hiras: [], jsaList: [], permits: [], templates: [], certificates: [], equipment: [], categories: [] });

  useEffect(() => {
    Promise.all([
      fetchAll('ad_user', `${ACTIVE}&$select=Name&$orderby=Name`),
      fetchAll('c_bpartner', `${ACTIVE}&$select=Name&$orderby=Name`),
      fetchAll('hse_workreference', "$filter=HSEStatus eq 'AP'"),
      fetchAll('hse_hira', "$filter=HSEStatus eq 'AP'"),
      fetchAll('hse_permit', '$orderby=Created desc'),
      fetchAll('hse_personneltemplate', `${ACTIVE}&$orderby=Name`),
      fetchAll('hse_personneldetail', `${ACTIVE}&$orderby=Created`),
      fetchAll('hse_equipment', `${ACTIVE}&$orderby=Value`),
      fetchAll('hse_equipmenttemplate', `${ACTIVE}&$orderby=SeqNo`),
      fetchAll('hse_jsa', "$filter=HSEStatus eq 'AP' and IsActive eq true"),
    ]).then(([u, b, w, h, p, templates, certificates, equipment, categories, jsaList]) => setOptions((o) => ({
      ...o, users: u.map(option), partners: b.map(option), refs: w.map(option), hiras: h.map(option), permits: p.map(option), templates, certificates, equipment, categories, jsaList,
    }))).catch(onError);
  }, [id, onError]);

  return options;
}
