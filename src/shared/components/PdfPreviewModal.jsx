import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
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
// Cara menampilkan:
//   • Desktop  → <iframe> (viewer PDF bawaan browser).
//   • Mobile   → dirender sendiri ke <canvas> pakai pdf.js. Chrome Android
//     tidak punya viewer PDF inline (iframe hanya menampilkan placeholder
//     "Buka"), dan iOS Safari hanya menampilkan halaman pertama. Dengan
//     canvas, semua halaman tampil di dalam modal.
//   pdf.js dimuat lazy (dynamic import) — tidak menambah bundle awal dan
//   tidak diunduh di desktop.
//
// Dependensi:  npm i pdfjs-dist@4
// (memakai build "legacy" supaya jalan di Android WebView / Chrome lama;
//  import `?url` untuk worker mengasumsikan Vite)
// ─────────────────────────────────────────────────────────────────────────────

// Perlu viewer canvas? Mobile (termasuk iPadOS yang menyamar sebagai Mac)
// atau browser yang melaporkan tidak punya viewer PDF inline.
const needsCanvasViewer = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobile =
    /Android|iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return isMobile || navigator.pdfViewerEnabled === false;
};

// pdf.js dimuat sekali, hasilnya dipakai ulang antar pembukaan modal.
let pdfjsPromise = null;
const loadPdfJs = () => {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ])
      .then(([lib, worker]) => {
        lib.GlobalWorkerOptions.workerSrc = worker.default;
        return lib;
      })
      .catch((err) => {
        pdfjsPromise = null; // izinkan retry kalau gagal dimuat
        throw err;
      });
  }
  return pdfjsPromise;
};

const HOST_PADDING = 8;

// Render semua halaman PDF (dari blob URL) ke <canvas>, berurutan supaya
// memori mobile tidak melonjak. Lebar canvas mengikuti lebar kontainer.
const PdfCanvasViewer = ({ url, onError }) => {
  const hostRef = useRef(null);
  const [rendering, setRendering] = useState(true);
  const [progress, setProgress]   = useState({ done: 0, total: 0 });

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let cancelled  = false;
    let doc        = null;
    let renderTask = null;

    host.replaceChildren();
    setRendering(true);
    setProgress({ done: 0, total: 0 });

    (async () => {
      try {
        const [pdfjs, buf] = await Promise.all([
          loadPdfJs(),
          fetch(url).then((r) => r.arrayBuffer()),
        ]);
        if (cancelled) return;

        doc = await pdfjs.getDocument({ data: buf }).promise;
        if (cancelled) { doc.destroy(); return; }
        setProgress({ done: 0, total: doc.numPages });

        const cssWidth = Math.max(host.clientWidth - HOST_PADDING * 2, 200);
        const dpr      = Math.min(window.devicePixelRatio || 1, 2.5);

        for (let n = 1; n <= doc.numPages; n += 1) {
          const page = await doc.getPage(n);
          if (cancelled) return;

          const base     = page.getViewport({ scale: 1 });
          const scale    = cssWidth / base.width;
          const viewport = page.getViewport({ scale: scale * dpr });

          const canvas = document.createElement('canvas');
          canvas.width  = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.cssText =
            `display:block;margin:0 auto ${HOST_PADDING}px;background:#fff;` +
            `width:${cssWidth}px;height:${viewport.height / dpr}px;` +
            'box-shadow:0 1px 4px rgba(0,0,0,0.2);';
          host.appendChild(canvas);

          renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport });
          await renderTask.promise;
          page.cleanup();

          if (cancelled) return;
          setProgress({ done: n, total: doc.numPages });
          if (n === 1) setRendering(false); // halaman pertama sudah tampil
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Gagal merender PDF:', err);
          onErrorRef.current?.(err);
        }
      }
    })();

    return () => {
      cancelled = true;
      try { renderTask?.cancel(); } catch { /* sudah selesai */ }
      try { doc?.destroy(); } catch { /* abaikan */ }
      host.replaceChildren();
    };
  }, [url]);

  const stillLoadingPages = progress.total > 0 && progress.done < progress.total;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div
        ref={hostRef}
        style={{
          position: 'absolute', inset: 0, overflow: 'auto',
          padding: `${HOST_PADDING}px`, boxSizing: 'border-box',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-x pan-y pinch-zoom',
        }}
      />
      {rendering && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
          justifyContent: 'center', color: COLOR.textMd, fontSize: '13px',
          pointerEvents: 'none',
        }}>
          ⏳ Menampilkan dokumen...
        </div>
      )}
      {!rendering && stillLoadingPages && (
        <div style={{
          position: 'absolute', right: '10px', bottom: '10px',
          background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: '11px',
          padding: '4px 8px', borderRadius: '10px', pointerEvents: 'none',
        }}>
          Halaman {progress.done}/{progress.total}
        </div>
      )}
    </div>
  );
};

const PdfPreviewModal = ({ title = 'Preview', loadPdf, resetKey, onClose }) => {
  const [pdf, setPdf]         = useState(null);   // { url, fileName }
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  const useCanvas = useMemo(needsCanvasViewer, []);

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

  // Kalau render canvas gagal (mis. pdf.js tidak termuat / file rusak),
  // tampilkan pesan yang mengarahkan ke Download.
  const handleCanvasError = useCallback(() => {
    setError('Preview tidak dapat ditampilkan di perangkat ini. Gunakan tombol Download untuk membuka dokumen.');
  }, []);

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
            {/* "Tab baru" hanya relevan untuk viewer iframe; di mode canvas
                (mobile) membuka blob PDF di tab baru malah memicu unduhan. */}
            {!useCanvas && (
              <button
                onClick={() => pdf && window.open(pdf.url, '_blank', 'noopener')}
                disabled={!pdf}
                style={{ ...headBtn, opacity: pdf ? 1 : 0.5 }}
                title="Buka di tab baru"
              >
                <span>↗️</span><span className="btn-label">Tab baru</span>
              </button>
            )}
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
          {pdf && !error && (
            useCanvas ? (
              <PdfCanvasViewer url={pdf.url} onError={handleCanvasError} />
            ) : (
              <iframe
                title={title}
                src={pdf.url}
                style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default PdfPreviewModal;