import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { STATUS } from '../api/permitApi';
import SheetHeader from '@/features/management/shared/components/SheetHeader';
import usePermitDocument from '../hooks/usePermitDocument';
import useFillHeight from '@/shared/hooks/useFillHeight';
import PermitHeaderForm, { fieldCls, fieldStyle } from '../components/PermitHeaderForm';
import PermitDetail from '../components/PermitDetail';
import ConfirmModal from '../components/ConfirmModal';
import StatusActionModal from '../components/StatusActionModal';
import usePermitStatusActions from '../hooks/usePermitStatusActions';
import WeatherBanner from '../components/WeatherBanner';
import '@/css/PermitContainer.css';
import RecordNav from '@/features/management/shared/components/RecordNav';

const actionCls = 'min-w-32 text-sm uppercase hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40';
// Warna dan radius ditulis sebagai style agar tidak ditimpa CSS global pada <button>
const actionStyle = { padding: '10px 24px', background: '#171717', color: '#ffffff', borderRadius: 8 };

export default function PermitPage() {
  const form = usePermitDocument();
  const { id, doc, options, busy, message, status, headerOpen, closureOpen, openDoc, run } = form;
  const actions = usePermitStatusActions(form);
  // Tombol STOP di Dashboard HSE: buka dialog Suspend setelah permit termuat
  const request = useLocation().state;
  const handled = useRef(null);
  useEffect(() => {
    if (!request?.suspend || handled.current === request.suspend || busy || String(doc?.id) !== id) return;
    handled.current = request.suspend;
    if (status === 'AC') actions.askSuspend(request.note);
    else form.showError(`Permit ini sudah tidak Active (${STATUS[status] || status}).`);
  });
  const monitorDirty = form.rows.monitor.some((r) => r.dirty);
  const [pageRef, height] = useFillHeight();
  return (
    <div ref={pageRef} className="permit-page bg-slate-50 text-neutral-900" style={{ height, overflowY: 'auto', padding: 'clamp(8px, 3vw, 24px)' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <SheetHeader title="Dokumen Pengajuan Permit Kerja" text="Setiap pekerjaan yang mengandung potensi bahaya harus mengajukan permit atau ijin kerja." />
        <div className="flex flex-wrap items-center justify-end gap-3 border-y-2 border-cyan-300" style={{ padding: '16px clamp(16px, 4vw, 56px)' }}>
          <p className="mr-auto uppercase">{doc ? `${doc.DocumentNo} / ${STATUS[status] || status}` : 'Dokumen baru'}</p>
          <RecordNav ids={options.permits.map(([v]) => v)} current={id} onOpen={openDoc}>
            <select aria-label="Buka permit" className={`${fieldCls} sm:!w-56`} style={fieldStyle} value={id || ''} onChange={(e) => openDoc(e.target.value)}>
            <option value="">Permit baru</option>
            {options.permits.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          </RecordNav>
          {actions.isApproved ? (
            <>
              <button type="button" className={actionCls} style={actionStyle} disabled={busy || !actions.canChange} onClick={actions.askChange}>Ubah</button>
              <button type="button" className={actionCls} style={actionStyle} disabled={busy} onClick={actions.askClose}>Close</button>
            </>
          ) : (
            <>
              <button type="button" className={actionCls} style={actionStyle} disabled={busy || (!!doc && !closureOpen)} onClick={() => run(false)}>Simpan</button>
              <button type="button" className={actionCls} style={actionStyle} disabled={busy || !doc || !headerOpen} onClick={() => run(true)}>Ajukan</button>
            </>
          )}
        </div>
        {message && <div role="alert" className={`rounded-lg text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`} style={{ margin: '16px 24px 0', padding: 12 }}>{message.text}</div>}
        <WeatherBanner workReferenceId={form.header.HSE_WorkReference_ID} />
        <PermitHeaderForm {...form} />
        <PermitDetail {...form} />
        {/* Tombol Simpan diganti Ubah/Close: monitoring tetap butuh cara menyimpan */}
        {actions.isApproved && monitorDirty && (
          <div className="flex justify-end" style={{ padding: '0 clamp(16px, 4vw, 56px) 24px' }}>
            <button type="button" className={actionCls} style={actionStyle} disabled={busy} onClick={() => run(false)}>Simpan monitoring</button>
          </div>
        )}
      </div>
      {actions.choose && <StatusActionModal {...actions.choose} />}
      <ConfirmModal {...actions.confirm} />
    </div>
  );
}