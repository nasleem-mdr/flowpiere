import React, { useEffect, useRef, useState, useCallback } from 'react';
import { COLOR, RADIUS } from '@/utils/styleTokens';

// ─────────────────────────────────────────────────────────────────────────────
// PdfPreviewModal.jsx  (shared — @/shared/components/)
// Modal generik untuk preview PDF. Dokumen apa pun bisa dipakai selama
// punya fungsi yang mengembalikan { url, fileName } (blob URL), mis.
// getOrderPDFBlobUrl atau getRequisitionPDFBlobUrl. PDF yang tampil SAMA
// dengan hasil Download, jadi layout dijamin identik.
//
// Props:
//   title    : judul di header modal
//   loadPdf  : () => Promise<{ url, fileName }>   (blob URL dibebaskan modal ini)
//   resetKey : nilai yang berubah = PDF dibuat ulang (mis. id dokumen)
//   onClose  : dipanggil saat modal ditutup
//
// Catatan mobile: sebagian browser mobile (terutama iOS Safari) hanya
// menampilkan halaman pertama PDF di dalam iframe — karena itu ada tombol
// "Tab baru". Class "btn-label" disembunyikan di mobile lewat App.css.
// ─────────────────────────────────────────────────────────────────────────────
const PdfPreviewModal = ({ title = 'Preview', loadPdf, resetKey, onClose }) => {
  const [pdf, setPdf]         = useState(null);   // { url, fileName }
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  // loadPdf disimpan di ref supaya PDF hanya dibuat ulang saat resetKey
  // berubah, bukan setiap parent render ulang dan identitas fungsi berganti.
  const loadRef = useRef(loadPdf);
  loadRef.current = loadPdf;

  useEffect(() => {
    let cancelled = false;
    let createdUrl = null;
    setLoading(true);
    setError('');
    setPdf(null);

    (async () => {
      try {
        const result = await loadRef.current();
        if (cancelled) { URL.revokeObjectURL(result.url); return; }
        createdUrl = result.url;
        setPdf(result);
      } catch (err) {
        console.error('Gagal membuat preview:', err);
        if (!cancelled) setError(err?.message || 'Gagal membuat preview.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [resetKey]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleDownload = useCallback(() => {
    if (!pdf) return;
    const a = document.createElement('a');
    a.href = pdf.url;
    a.download = pdf.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [pdf]);

  const headBtn = {
    display: 'inline-flex', alignItems: 'center', gap: '4px',
    background: '#f3f4f6', border: 'none', borderRadius: RADIUS.sm,
    padding: '6px 10px', fontSize: '12px', fontWeight: 600,
    color: COLOR.textDk, cursor: 'pointer', whiteSpace: 'nowrap',
  };

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom))',
      }}
    >
      <div style={{
        background: COLOR.surface, borderRadius: RADIUS.lg || RADIUS.md,
        width: 'min(900px, 100%)', height: 'min(94dvh, 1100px)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
          padding: '10px 14px', borderBottom: `1px solid ${COLOR.border}`, flexShrink: 0,
        }}>
          <span style={{
            fontWeight: 700, fontSize: '14px', color: COLOR.textDk,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            👁️ {title}
          </span>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
            <button
              onClick={() => pdf && window.open(pdf.url, '_blank', 'noopener')}
              disabled={!pdf}
              style={{ ...headBtn, opacity: pdf ? 1 : 0.5 }}
              title="Buka di tab baru"
            >
              <span>↗️</span><span className="btn-label">Tab baru</span>
            </button>
            <button
              onClick={handleDownload}
              disabled={!pdf}
              style={{ ...headBtn, opacity: pdf ? 1 : 0.5 }}
              title="Download PDF"
            >
              <span>⬇️</span><span className="btn-label">Download</span>
            </button>
            <button onClick={onClose} style={{ ...headBtn, background: COLOR.dangerLt, color: COLOR.danger }} title="Tutup">
              ✕
            </button>
          </div>
        </div>

        {/* Isi */}
        <div style={{ flex: 1, minHeight: 0, background: '#e5e7eb', position: 'relative' }}>
          {loading && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
              justifyContent: 'center', color: COLOR.textMd, fontSize: '13px',
            }}>
              ⏳ Membuat preview...
            </div>
          )}
          {!loading && error && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
              justifyContent: 'center', padding: '20px', textAlign: 'center',
              color: COLOR.danger, fontSize: '13px',
            }}>
              ⚠ {error}
            </div>
          )}
          {pdf && (
            <iframe
              title={title}
              src={pdf.url}
              style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default PdfPreviewModal;