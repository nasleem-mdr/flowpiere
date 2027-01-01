import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAll } from '@/shared/api/recordApi';
import { inputCls } from '@/features/management/shared/utils/formUtils';
import { btn, dark } from './common';
import './ProductPickerModal.css';

const PAGE_SIZE = 25;

// Pemilih Product dengan pencarian dan halaman di server, aman untuk ribuan produk.
// onConfirm menerima [{ id, name, uomId, qty }] dan mengembalikan true kalau modal boleh ditutup.
export default function ProductPickerModal({ multiple, used, uoms = [], busy, onConfirm, onClose, children }) {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState({}); // pilihan bertahan saat ganti halaman/filter

  useEffect(() => {
    fetchAll('m_product_category', '$filter=IsActive eq true&$orderby=Name')
      .then(setCategories).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(input.trim()); setPage(0); }, 350);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    let stale = false;
    const term = encodeURIComponent(search.toUpperCase().replace(/'/g, "''"));
    const filter = ['IsActive eq true', 'IsSummary eq false',
      category && `M_Product_Category_ID eq ${Number(category)}`,
      term && `(contains(toupper(Name),'${term}') or contains(toupper(Value),'${term}'))`].filter(Boolean).join(' and ');
    setLoading(true);
    idempiereApi(`/models/m_product?$filter=${filter}&$orderby=Name&$top=${PAGE_SIZE}&$skip=${page * PAGE_SIZE}`)
      .then((res) => { if (!stale) { setResult({ rows: res.records || [], total: res['row-count'] || 0 }); setError(''); } })
      .catch((e) => { if (!stale) { setResult({ rows: [], total: 0 }); setError(e.message); } })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [category, search, page]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const toItem = (p) => ({ id: p.id, code: p.Value, name: p.Name, uomId: fkId(p.C_UOM_ID), qty: '1' });
  const toggle = (p) => setPicked((s) => {
    if (!multiple) return { [p.id]: toItem(p) };
    const next = { ...s };
    if (next[p.id]) delete next[p.id]; else next[p.id] = toItem(p);
    return next;
  });
  const pageAll = result.rows.length > 0 && result.rows.every((p) => picked[p.id]);
  const togglePage = () => setPicked((s) => {
    const next = { ...s };
    result.rows.forEach((p) => { if (pageAll) delete next[p.id]; else if (!next[p.id]) next[p.id] = toItem(p); });
    return next;
  });

  const items = Object.values(picked);
  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  const badQty = multiple && items.some((i) => !(Number(i.qty) > 0));
  const uomName = (id) => uoms.find(([k]) => String(k) === String(id))?.[1] ?? '';

  const confirm = async () => {
    setError('');
    const failure = await onConfirm(items);
    if (!failure) return onClose();
    // Yang sudah tersimpan dibuang dari pilihan supaya tidak dobel saat diulang
    setPicked((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !failure.saved.includes(Number(k)))));
    setError(failure.message);
  };

  return createPortal(
    <div className="product-picker">
      <div className="product-picker-box" role="dialog" aria-modal="true" aria-label="Pilih Product">
        <header>
          <h2>Pilih Product</h2>
          <button type="button" className={btn} disabled={busy} onClick={onClose}>Tutup</button>
        </header>
        <div className="product-picker-filter">
          <select aria-label="Product Category" className={inputCls} value={category} onChange={(e) => { setCategory(e.target.value); setPage(0); }}>
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.Name}</option>)}
          </select>
          <input type="search" aria-label="Cari product" className={inputCls} placeholder="Cari kode atau nama product" autoFocus value={input} onChange={(e) => setInput(e.target.value)} />
        </div>
        {error && <p role="alert" className="product-picker-error">{error}</p>}
        <div className="product-picker-list">
          <table>
            <thead>
              <tr>
                <th>{multiple && <input type="checkbox" aria-label="Pilih semua di halaman ini" checked={pageAll} onChange={togglePage} />}</th>
                <th>Kode</th><th>Nama</th><th>UOM</th>{multiple && <th>Qty</th>}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((p) => (
                <tr key={p.id} className={picked[p.id] ? 'is-selected' : ''} onClick={() => toggle(p)}>
                  <td><input type={multiple ? 'checkbox' : 'radio'} aria-label={`Pilih ${p.Name}`} checked={!!picked[p.id]} onChange={() => toggle(p)} onClick={(e) => e.stopPropagation()} /></td>
                  <td>{p.Value}</td>
                  <td>{p.Name}{used?.has(p.id) && <span className="product-picker-used">sudah ada</span>}</td>
                  <td>{p.C_UOM_ID?.identifier ?? uomName(fkId(p.C_UOM_ID))}</td>
                  {multiple && (
                    <td onClick={(e) => e.stopPropagation()}>
                      {picked[p.id] && <input type="number" min="0" step="any" aria-label={`Qty ${p.Name}`} className="product-picker-qty" value={picked[p.id].qty}
                        onChange={(e) => { const qty = e.target.value; setPicked((s) => ({ ...s, [p.id]: { ...s[p.id], qty } })); }} />}
                    </td>
                  )}
                </tr>
              ))}
              {!result.rows.length && <tr><td colSpan={multiple ? 5 : 4}>{loading ? 'Memuat...' : 'Product tidak ditemukan.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="product-picker-pages">
          <span>{loading ? 'Memuat...' : `${result.total} product`}</span>
          <button type="button" className={btn} disabled={loading || page === 0} onClick={() => setPage(page - 1)}>Prev</button>
          <span>{page + 1} / {pages}</span>
          <button type="button" className={btn} disabled={loading || page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
        <footer>
          {children}
          <span className="product-picker-count">{items.length} dipilih</span>
          {items.length > 0 && <button type="button" className={btn} disabled={busy} onClick={() => setPicked({})}>Kosongkan</button>}
          <button type="button" className={btn} style={dark} disabled={busy || !items.length || badQty} onClick={confirm}>
            {busy ? 'Menyimpan...' : multiple ? `Tambahkan ${items.length} baris` : 'Pakai product'}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
