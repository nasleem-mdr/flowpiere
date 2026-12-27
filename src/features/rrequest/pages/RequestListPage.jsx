import React, { useEffect, useState } from 'react';
import useFillHeight from '@/features/hse/shared/hooks/useFillHeight';
import '@/css/Request.css';
import { Link } from 'react-router-dom';
import { searchRequests } from '../api/requestApi';

export default function RequestListPage() {
  const [pageRef, height] = useFillHeight();
  const [text, setText] = useState('');
  const [state, setState] = useState({ rows: [], loading: true, error: '' });

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => searchRequests(text)
      .then((rows) => live && setState({ rows, loading: false, error: '' }))
      .catch((e) => live && setState({ rows: [], loading: false, error: e.message })), 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text]);

  return (
    <div ref={pageRef} style={{ height }} className="rq overflow-y-auto bg-slate-50 text-neutral-900">
      <header className="mb-3 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-lg font-bold uppercase">Request</h1>
        <input aria-label="Cari request" placeholder="Cari nomor atau ringkasan" value={text} onChange={(e) => setText(e.target.value)}
          className="rounded-md border border-cyan-300 bg-white px-3 py-2 text-sm" />
        <Link to="/request/new" className="rounded-lg border border-neutral-900 bg-white px-4 py-2 text-sm uppercase">Request baru</Link>
      </header>
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>}
      {!state.rows.length && !state.error && <p className="text-sm">{state.loading ? 'Memuat...' : 'Belum ada request.'}</p>}
      <ul className="flex flex-col gap-2">
        {state.rows.map((r) => (
          <li key={r.id}>
            <Link to={`/request/${r.id}`} className="block rounded-md border border-cyan-300 bg-white p-3 text-sm hover:bg-cyan-50">
              <span className="text-xs text-cyan-800">{[r.DocumentNo, r.R_RequestType_ID?.identifier, r.R_Status_ID?.identifier, r.SalesRep_ID?.identifier].filter(Boolean).join(' | ')}</span>
              <span className="line-clamp-2">{r.Summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
