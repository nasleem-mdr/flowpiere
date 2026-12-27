import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getLoginInfo } from '@/shared/hooks/useLoginInfo';
import { getRequest, saveRequest, getUpdates, fkId } from '../api/requestApi';
import { FIELDS, fromRecord, toBody } from '../utils/requestFields';
import useRequestOptions from './useRequestOptions';

const blank = () => ({ PriorityUser: '5', ConfidentialType: 'A', SalesRep_ID: String(getLoginInfo().userId || '') });

export default function useRequestForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const saved = useLocation().state?.saved;
  const [state, setState] = useState({ values: blank(), labels: {}, original: {}, record: null });
  const [updates, setUpdates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(saved ? { text: saved } : null);
  const [showMissing, setShowMissing] = useState(false);
  const { values, labels, original, record } = state;
  const fail = useCallback((e) => setMessage({ error: true, text: e.message }), []);
  const options = useRequestOptions(values.R_RequestType_ID, values.C_BPartner_ID, fail);

  const load = useCallback(async (requestId) => {
    setBusy(true);
    try {
      const r = await getRequest(requestId);
      const data = fromRecord(r);
      setState({ ...data, original: data.values, record: r });
      setUpdates(await getUpdates(requestId).catch(() => []));
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [fail]);

  useEffect(() => {
    setShowMissing(false);
    setUpdates([]);
    setState({ values: blank(), labels: {}, original: {}, record: null });
    if (id) load(id);
  }, [id, load]);

  // Tipe default (IsDefault) untuk request baru
  useEffect(() => {
    const type = options.typeRecords.find((t) => t.IsDefault);
    if (!id && type) setState((s) => (s.values.R_RequestType_ID ? s : { ...s, values: { ...s.values, R_RequestType_ID: String(type.id) } }));
  }, [id, options.typeRecords]);

  const change = (field, value, label) => setState((s) => {
    const next = { ...s.values, [field]: value };
    if (field === 'R_RequestType_ID') {
      next.R_Status_ID = '';
      const ct = options.typeRecords.find((t) => String(t.id) === value)?.ConfidentialType;
      if (ct) next.ConfidentialType = fkId(ct);
    }
    if (field === 'C_BPartner_ID') next.AD_User_ID = '';
    return { ...s, values: next, labels: { ...s.labels, [field]: label } };
  });

  async function save() {
    setMessage(null);
    const missing = FIELDS.filter(([f, , , , req]) => req && !String(values[f] || '').trim()).map(([, label]) => label);
    if (missing.length) {
      setShowMissing(true);
      return fail(new Error(`Lengkapi dulu: ${missing.join(', ')}`));
    }
    const body = toBody(values, original);
    if (!Object.keys(body).length) return setMessage({ text: 'Tidak ada perubahan.' });
    const orgId = getLoginInfo().orgId;
    if (!id && orgId) body.AD_Org_ID = orgId;
    setBusy(true);
    try {
      const result = await saveRequest(id, body);
      const text = `Request ${result.DocumentNo || ''} tersimpan.`;
      if (id) {
        setMessage({ text });
        await load(id);
      } else {
        // Tab "baru" tetap ter-mount: kosongkan agar tidak tersimpan dua kali
        const type = values.R_RequestType_ID;
        setState({ values: { ...blank(), R_RequestType_ID: type }, labels: {}, original: {}, record: null });
        setShowMissing(false);
        navigate(`/request/${result.id}`, { replace: true, state: { saved: text } });
      }
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return { id, record, values, labels, options, updates, busy, message, showMissing, change, save, locked: record?.Processed === true };
}
