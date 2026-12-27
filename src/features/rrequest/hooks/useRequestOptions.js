import { useEffect, useState } from 'react';
import { fetchList } from '../api/requestApi';
import { PRIORITIES, CONFIDENTIAL } from '../utils/requestFields';

const option = (r) => [String(r.id), r.Name];
const active = 'IsActive eq true';

export default function useRequestOptions(typeRecordId, partnerId, onError) {
  const [base, setBase] = useState({ types: [], typeRecords: [], users: [], categories: [], groups: [], resolutions: [], activities: [] });
  const [statuses, setStatuses] = useState([]);
  const [contacts, setContacts] = useState([]);

  useEffect(() => {
    Promise.all(['r_requesttype', 'ad_user', 'r_category', 'r_group', 'r_resolution', 'c_activity'].map((t) => fetchList(t)))
      .then(([typeRecords, ...rest]) => {
        const [users, categories, groups, resolutions, activities] = rest.map((list) => list.map(option));
        setBase({ types: typeRecords.map(option), typeRecords, users, categories, groups, resolutions, activities });
      })
      .catch(onError);
  }, [onError]);

  // Status mengikuti Status Category milik tipe request
  const category = base.typeRecords.find((t) => String(t.id) === typeRecordId)?.R_StatusCategory_ID;
  const categoryId = category?.id ?? category;
  useEffect(() => {
    let live = true;
    setStatuses([]);
    if (categoryId) fetchList('r_status', `${active} and R_StatusCategory_ID eq ${categoryId}`, 'SeqNo')
      .then((l) => live && setStatuses(l.map(option))).catch(onError);
    return () => { live = false; };
  }, [categoryId, onError]);

  useEffect(() => {
    let live = true;
    setContacts([]);
    if (partnerId) fetchList('ad_user', `${active} and C_BPartner_ID eq ${partnerId}`)
      .then((l) => live && setContacts(l.map(option))).catch(onError);
    return () => { live = false; };
  }, [partnerId, onError]);

  return { ...base, statuses, contacts, priorities: PRIORITIES, confidential: CONFIDENTIAL };
}
