import React, { useEffect, useState } from 'react';
import { fetchAll } from '@/shared/api/recordApi';
import { today, inputCls } from '@/features/management/shared/utils/formUtils';
import { runProcess } from '../procureForms';
import { btn, dark } from './common';

// Pilih beberapa Rencana Kerja Completed menurut rentang tanggal dokumen
export default function CopyPlans({ surveyId, act, busy }) {
  const [from, setFrom] = useState(`${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today());
  const [plans, setPlans] = useState([]);
  const [picked, setPicked] = useState([]);
  useEffect(() => {
    setPicked([]);
    fetchAll('nsp_workplan', `$filter=DocStatus eq 'CO' and DateDoc ge '${from}' and DateDoc le '${to}'&$orderby=DateDoc`)
      .then(setPlans).catch(() => setPlans([]));
  }, [from, to]);
  return (
    <details className="proc-copy border border-slate-300 bg-white">
      <summary>Ambil dari Rencana Kerja</summary>
      <div className="flex flex-wrap gap-2">
        <input type="date" aria-label="Dari" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="Sampai" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {plans.map((p) => (
        <label key={p.id} className="flex gap-2">
          <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
          {p.DocumentNo} · {p.DateDoc?.slice(0, 10)} · {p.Description}
        </label>
      ))}
      <button type="button" className={btn} style={dark} disabled={busy || !picked.length} onClick={() => act(() => runProcess('nsp_copyfromworkplan', 'nsp_survey', surveyId, {
        NSP_DateFrom: `${from}T00:00:00Z`, NSP_DateTo: `${to}T00:00:00Z`, NSP_WorkPlan_ID: picked.join(',') }))}>Ambil baris terpilih</button>
    </details>
  );
}
