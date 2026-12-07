import { useEffect, useRef, useState } from 'react';
import { COLOR, RADIUS } from '@/utils/styleTokens';

/** ─────────────────────────────────────────────────────────────────────────────
* SubstituteProductModal.jsx
* Pilih produk pengganti untuk 1 baris FPB saat membuat PO. Daftar dibatasi ke
* M_Product_Category yang SAMA dengan produk utama FPB (line.CategoryID).
*
* Props:
*   isOpen, onClose
*   line            baris FPB (butuh CategoryID, CategoryName, M_Product_ID,
*                   ProductName, originalLine?)
*   searchProducts  ({ categoryId, excludeProductId, search }) => Promise<Product[]>
*   onSelect        (product) => Promise<{ ok, error? }>  — kalau ok:false, pesan
*                   error ditampilkan di sini & modal tetap terbuka.
* ─────────────────────────────────────────────────────────────────────────────
*/
const SubstituteProductModal = ({ isOpen, onClose, line, searchProducts, onSelect }) => {
  const [search, setSearch]     = useState('');
  const [options, setOptions]   = useState([]);
  const [loading, setLoading]   = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [error, setError]       = useState('');
  const reqSeq = useRef(0);

  const orig = line?.originalLine ?? line;   // selalu acu ke produk UTAMA FPB

  // Reset saat dibuka
  useEffect(() => {
    if (isOpen) { setSearch(''); setOptions([]); setError(''); setApplyingId(null); }
  }, [isOpen, line?.M_RequisitionLine_ID]);

  // Load/cari (debounce 300ms). reqSeq mencegah hasil lama menimpa hasil baru.
  useEffect(() => {
    if (!isOpen || !orig?.CategoryID) return undefined;
    const seq = ++reqSeq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const list = await searchProducts({
          categoryId: orig.CategoryID,
          excludeProductId: orig.M_Product_ID,
          search,
        });
        if (seq === reqSeq.current) setOptions(list);
      } catch (err) {
        console.error('[SubstituteProductModal] gagal cari produk pengganti:', err);
        if (seq === reqSeq.current) { setOptions([]); setError('Gagal memuat daftar produk pengganti.'); }
      } finally {
        if (seq === reqSeq.current) setLoading(false);
      }
    }, search ? 300 : 0);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, search, orig?.CategoryID, orig?.M_Product_ID]);

  if (!isOpen || !line) return null;

  const handlePick = async (product) => {
    setError('');
    setApplyingId(product.M_Product_ID);
    const res = await onSelect(product);
    setApplyingId(null);
    if (res?.ok) onClose();
    else setError(res?.error || 'Gagal mengganti produk.');
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1700, padding: '16px',
    }}>
      <div style={{
        background: COLOR.surface, borderRadius: RADIUS.xl, width: '100%', maxWidth: '480px',
        maxHeight: '80vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 8px 40px rgba(0,0,0,0.3)',
      }}>
        <div style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          padding: '14px 16px', borderBottom: `1px solid ${COLOR.border}`, flexShrink: 0, gap: '10px',
        }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '14px', color: COLOR.textDk }}>🔄 Ganti Produk</div>
            <div style={{ fontSize: '12px', color: COLOR.textMd, marginTop: '2px' }}>
              Pengganti untuk <strong>{orig.ProductName}</strong>
            </div>
            <div style={{ fontSize: '11px', color: COLOR.textLt }}>
              Kategori: {orig.CategoryName || '—'} · UOM FPB: {orig.UomName}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(0,0,0,0.06)', border: 'none', color: COLOR.textMd, borderRadius: '50%',
              width: '28px', height: '28px', fontSize: '14px', cursor: 'pointer', flexShrink: 0,
            }}
          >✕</button>
        </div>

        <div style={{ padding: '12px 16px 0', flexShrink: 0 }}>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Cari nama / kode produk dalam kategori ini..."
            autoFocus
            style={{
              width: '100%', boxSizing: 'border-box', padding: '9px 12px',
              border: `1.5px solid ${COLOR.border}`, borderRadius: RADIUS.md, fontSize: '13px', outline: 'none',
            }}
          />
          {error && (
            <div style={{
              fontSize: '11px', color: COLOR.danger, background: COLOR.dangerLt,
              borderRadius: RADIUS.sm, padding: '8px 10px', marginTop: '8px',
            }}>⚠ {error}</div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 16px', minHeight: 0 }}>
          {!orig.CategoryID ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: COLOR.textLt, fontSize: '13px' }}>
              Kategori produk utama tidak ditemukan — tidak bisa menampilkan opsi pengganti.
            </div>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: COLOR.textLt }}>⏳ Memuat produk...</div>
          ) : options.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: COLOR.textLt, fontSize: '13px' }}>
              {search ? 'Tidak ada produk yang cocok di kategori ini.' : 'Tidak ada produk lain di kategori ini.'}
            </div>
          ) : (
            options.map(p => {
              const isCurrent = String(p.M_Product_ID) === String(line.M_Product_ID);
              return (
                <button
                  key={p.M_Product_ID}
                  onClick={() => handlePick(p)}
                  disabled={applyingId !== null}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%',
                    textAlign: 'left', background: isCurrent ? COLOR.successLt : '#f7f9ff',
                    border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.md, padding: '10px 12px',
                    marginBottom: '6px', cursor: applyingId !== null ? 'wait' : 'pointer',
                    opacity: applyingId !== null && applyingId !== p.M_Product_ID ? 0.5 : 1,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: COLOR.textDk }}>{p.Name}</div>
                    <div style={{ fontSize: '11px', color: COLOR.textLt }}>
                      {p.Value}{p.BaseUOMName ? ` · ${p.BaseUOMName}` : ''}
                    </div>
                  </div>
                  <span style={{ fontSize: '11px', color: COLOR.primary, fontWeight: 700, flexShrink: 0 }}>
                    {applyingId === p.M_Product_ID ? '⏳' : isCurrent ? '✓ Dipakai' : 'Pilih'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default SubstituteProductModal;