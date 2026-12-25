import React from 'react';
import { STATUS } from '../shared/api/permitApi';
import SheetHeader from '../shared/components/SheetHeader';
import usePermitDocument from '../shared/hooks/usePermitDocument';
import useFillHeight from '../shared/hooks/useFillHeight';
import PermitHeaderForm, { fieldCls, fieldStyle } from '../shared/components/PermitHeaderForm';
import PermitDetail from '../shared/components/PermitDetail';
import '@/css/PermitContainer.css';

const actionCls = 'min-w-32 text-sm uppercase hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40';
// Warna dan radius ditulis sebagai style agar tidak ditimpa CSS global pada <button>
const actionStyle = { padding: '10px 24px', background: '#171717', color: '#ffffff', borderRadius: 8 };

export default function PermitPage() {
  const form = usePermitDocument();
  const { id, doc, options, busy, message, status, headerOpen, closureOpen, openDoc, run } = form;
  const [pageRef, height] = useFillHeight();
  return (
    <div ref={pageRef} className="permit-page bg-slate-50 text-neutral-900" style={{ height, overflowY: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <SheetHeader title="Dokumen Pengajuan Permit Kerja" text="Setiap pekerjaan yang mengandung potensi bahaya harus mengajukan permit atau ijin kerja." />
        <div className="flex flex-wrap items-center justify-end gap-3 border-y-2 border-cyan-300" style={{ padding: '16px clamp(16px, 4vw, 56px)' }}>
          <p className="mr-auto uppercase">{doc ? `${doc.DocumentNo} / ${STATUS[status] || status}` : 'Dokumen baru'}</p>
          <select aria-label="Buka permit" className={`${fieldCls} sm:!w-56`} style={fieldStyle} value={id || ''} onChange={(e) => openDoc(e.target.value)}>
            <option value="">Permit baru</option>
            {options.permits.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button type="button" className={actionCls} style={actionStyle} disabled={busy || (!!doc && !closureOpen)} onClick={() => run(false)}>Simpan</button>
          <button type="button" className={actionCls} style={actionStyle} disabled={busy || !doc || !headerOpen} onClick={() => run(true)}>Ajukan</button>
        </div>
        {message && <div role="alert" className={`rounded-lg text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`} style={{ margin: '16px 24px 0', padding: 12 }}>{message.text}</div>}
        <PermitHeaderForm {...form} />
        <PermitDetail {...form} />
      </div>
    </div>
  );
}