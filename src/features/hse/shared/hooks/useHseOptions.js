import { useEffect, useState } from 'react';
import { latest, activeList } from '../api/hseApi';

export default function useHseOptions({ kind, id, table, fields, source, onError }) {
  const [options, setOptions] = useState({});
  const put = (name, promise) => promise.then((list) => setOptions((o) => ({ ...o, [name]: list }))).catch(onError);
  useEffect(() => {
    put('docs', latest(table));
    if (kind === 'jsa' || fields.some((f) => f[4] === 'users')) put('users', activeList('ad_user'));
    if (fields.some((f) => f[4] === 'roles')) put('roles', activeList('ad_role'));
    if (kind === 'workReference') put('partners', activeList('c_bpartner'));
    if (kind === 'hira' || kind === 'jsa') put('refs', latest('hse_workreference', "HSEStatus eq 'AP'"));
  }, [id, kind]);
  useEffect(() => {
    if (source === 'PO' || source === 'SO') put('orders', latest('c_order', `IsSOTrx eq ${source === 'SO'} and (DocStatus eq 'CO' or DocStatus eq 'CL')`));
    if (source === 'PJ') put('projects', latest('c_project'));
    if (source === 'RQ') put('requests', latest('r_request'));
  }, [source]);

  return options;
}
