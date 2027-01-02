import React, { useLayoutEffect, useRef, useState } from 'react';
import { fkId } from '@/api/idempiereApi';
import useHseDocument from '../hooks/useHseDocument';
import useConfirmAction from '../hooks/useConfirmAction';
import Field from '../components/Field';
import HiraLines from '../components/HiraLines';
import SheetHeader from '@/features/management/shared/components/SheetHeader';
import ConfirmModal from '../components/ConfirmModal';
import { inputCls } from '@/features/management/shared/utils/formUtils';
import '@/css/PermitContainer.css';
import RecordNav from '@/features/management/shared/components/RecordNav';

const actionCls = 'min-w-32 text-sm uppercase hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40';

// Jarak ditulis sebagai style agar tidak ditimpa CSS global
const toolbarStyle = { padding: '16px clamp(16px, 4vw, 32px)' };
const formStyle = { padding: '24px clamp(16px, 4vw, 32px) 32px' };
const buttonStyle = { width: '100%', padding: '10px 24px', background: '#171717', color: '#ffffff', borderRadius: 8 };

// Gaya input di dalam Field; textarea dibuat selebar form
const formCls = [
  'grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3',
  '[&>*:has(textarea)]:col-span-full',
  '[&_input]:!px-3 [&_select]:!px-3 [&_textarea]:!px-3',
  '[&_input]:!py-2 [&_select]:!py-2 [&_textarea]:!py-2',
  '[&_input]:border-cyan-300 [&_select]:border-cyan-300 [&_textarea]:border-cyan-300',
  '[&_input]:!bg-white [&_select]:!bg-white [&_textarea]:!bg-white',
  '[&_input:disabled]:!bg-neutral-200 [&_select:disabled]:!bg-neutral-200 [&_textarea:disabled]:!bg-neutral-200',
  '[&_textarea]:min-h-24 [&_textarea]:w-full',
].join(' ');

// Tinggi area = sisa layar di bawah posisi halaman, supaya selalu bisa di-scroll
function useFillHeight() {
  const ref = useRef(null);
  const [height, setHeight] = useState();
  useLayoutEffect(() => {
    const measure = () => {
      const top = Math.max(0, ref.current.getBoundingClientRect().top);
      setHeight(window.innerHeight - top);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return [ref, height];
}

const HIRA_TEXT = 'Identifikasi potensi bahaya di tempat kerja, menilai tingkat risikonya, lalu menentukan langkah pengendalian sebelum terjadi kecelakaan atau penyakit akibat kerja.';

export default function HiraPage({ kind = 'hira', heading = 'Dokumen HIRA', text = HIRA_TEXT }) {
  const form = useHseDocument(kind);
  const { title, fields, id, doc, header, options, busy, open, linesOpen, approved, message, change, openDoc, run } = form;
  const confirm = useConfirmAction(form);
  const [pageRef, pageHeight] = useFillHeight();
  return (
    <div
      ref={pageRef}
      className="permit-page bg-slate-50 text-neutral-900"
      style={{ height: pageHeight, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: 'clamp(8px, 3vw, 24px)' }}
    >
      <div className="permit-wrap" style={{ display: 'block', height: 'auto', maxHeight: 'none', overflow: 'visible' }}>
        <div className="border-2 border-cyan-300 bg-white" style={{ height: 'auto', maxHeight: 'none' }}>
          <SheetHeader
            title={heading}
            text={text}
          />

          <div className="flex flex-wrap items-center justify-end gap-3 border-y-2 border-cyan-300" style={toolbarStyle}>
            <p className="mr-auto text-base uppercase">
              {doc ? `${doc.DocumentNo} / ${doc.HSEStatus?.identifier || fkId(doc.HSEStatus)}` : 'Dokumen baru'}
            </p>
            <RecordNav ids={(options.docs || []).map(([v]) => v)} current={id} onOpen={openDoc}>
            <select aria-label={`Buka ${title}`} className={`${inputCls} w-full sm:w-56`} style={{ padding: '8px 12px' }} value={id || ''} onChange={(e) => openDoc(e.target.value)}>
              <option value="">Dokumen baru</option>
              {(options.docs || []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </RecordNav>
            <div className="w-full sm:w-auto" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              {approved ? (
                <>
                  {kind === 'hira' && <button type="button" className={actionCls} style={buttonStyle} disabled={busy} onClick={confirm.askRevise}>Revisi</button>}
                  <button type="button" className={actionCls} style={buttonStyle} disabled={busy} onClick={confirm.askClose}>Tutup</button>
                </>
              ) : (
                <>
                  <button type="button" className={actionCls} style={buttonStyle} disabled={busy || !(open || linesOpen)} onClick={() => run(false)}>Simpan</button>
                  <button type="button" className={actionCls} style={buttonStyle} disabled={busy || !doc || !open} onClick={confirm.askSubmit}>Ajukan</button>
                </>
              )}
            </div>
          </div>

          {message && <div role="alert" className={`permit-alert rounded-lg text-sm ${message.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`} style={{ margin: '16px 32px 0', padding: 12 }}>{message.text}</div>}

          <section className={formCls} style={formStyle}>
            {fields.filter((f) => !f[5] || f[5](header)).map((f) => (
              <Field key={f[0]} field={f} values={header} options={options} value={header[f[0]]} disabled={!open} onChange={(v) => change(f[0], v)} />
            ))}
          </section>

          <HiraLines form={form} />
        </div>
      </div>
      <ConfirmModal {...confirm.modal} />
    </div>
  );
}