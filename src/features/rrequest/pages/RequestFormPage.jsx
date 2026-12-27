import React from 'react';
import useFillHeight from '@/features/hse/shared/hooks/useFillHeight';
import '@/css/Request.css';
import { Link } from 'react-router-dom';
import RequestFields from '../components/RequestFields';
import useRequestForm from '../hooks/useRequestForm';

export default function RequestFormPage() {
  const [pageRef, height] = useFillHeight();
  const form = useRequestForm();
  const { record, updates, busy, message, locked, save } = form;
  return (
    <div ref={pageRef} style={{ height }} className="rq overflow-y-auto bg-slate-50 text-neutral-900">
      <div className="border-2 border-cyan-300 bg-white">
        <header className="flex flex-wrap items-center gap-3 p-4">
          <div className="mr-auto">
            <h1 className="text-lg font-bold uppercase">{record ? record.DocumentNo : 'Request baru'}</h1>
            {locked && <p className="text-sm text-neutral-500">Sudah ditutup final, tidak bisa diubah.</p>}
          </div>
          <Link to="/request" className="text-sm underline">Daftar request</Link>
          {record && <Link to="/request/new" className="text-sm underline">Request baru</Link>}
          <button type="button" className="text-sm uppercase disabled:opacity-40" style={{ padding: '10px 24px', background: '#171717', color: '#fff', borderRadius: 8 }} disabled={busy || locked} onClick={save}>Simpan</button>
        </header>
        {message && <p role="alert" className={`mx-4 mb-4 rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</p>}
        <RequestFields {...form} />
        {updates.length > 0 && (
          <section className="border-t border-cyan-300 p-4 text-sm">
            <h2 className="mb-2 font-semibold uppercase">Riwayat tindak lanjut</h2>
            {updates.map((u) => <p key={u.id} className="mb-2 whitespace-pre-wrap"><strong>{(u.Created || '').slice(0, 10)}</strong> {u.Result}</p>)}
          </section>
        )}
      </div>
    </div>
  );
}
