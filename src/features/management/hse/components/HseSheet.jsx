import React from 'react';
import { fkId } from '@/api/idempiereApi';
import { inputCls } from '@/features/management/shared/utils/formUtils';
import useConfirmAction from '../hooks/useConfirmAction';
import SheetHeader from '@/features/management/shared/components/SheetHeader';
import ConfirmModal from './ConfirmModal';
import '@/css/SeoForm.css';
import RecordNav from '@/features/management/shared/components/RecordNav';

// Kerangka lembar formulir: header bergambar, baris aksi, isian, dan modal konfirmasi
export default function HseSheet({ header, form, children }) {
  const { id, doc, options, busy, filling, open, approved, closed, message, openDoc, run } = form;
  const confirm = useConfirmAction(form);
  return (
    <div className="seo-page">
      <div className="seo-card">
        <SheetHeader {...header} />
        <div className="seo-bar">
          <div className="seo-doc">
            <RecordNav ids={(options.docs || []).map(([v]) => v)} current={id} onOpen={openDoc}>
            <select aria-label="Nomor dokumen" className={inputCls} value={id || ''} onChange={(e) => openDoc(e.target.value)}>
              <option value="">Dokumen baru</option>
              {(options.docs || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </RecordNav>
            <span className="text-sm">/ {doc ? doc.HSEStatus?.identifier || fkId(doc.HSEStatus) : 'Draft'}</span>
          </div>
          {approved && <button disabled={busy} onClick={confirm.askClose}>Tutup</button>}
          {!approved && !closed && <>
            <button disabled={busy || filling || !open} onClick={() => run(false)}>Simpan</button>
            <button disabled={busy || filling || !doc || !open} onClick={confirm.askSubmit}>Ajukan</button>
          </>}
        </div>
        {message && <div role="alert" className={`seo-alert rounded-lg p-3 text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</div>}
        <section className="seo-grid">
          {children}
        </section>
      </div>
      <ConfirmModal {...confirm.modal} />
    </div>
  );
}
