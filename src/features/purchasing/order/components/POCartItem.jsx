import React from 'react';
import QtyStepper from '@/shared/components/common/QtyStepper';
import UomSelector from '@/shared/components/product/UomSelector';
import { COLOR, RADIUS } from '@/utils/styleTokens';
import { formatCurrency } from '@/utils/currency';
import LineTotalInput from './LineTotalInput';
import { lineAmount } from '@/utils/lineAmount';

// Format qty untuk preview konversi — buang residu floating point (mis.
// 5.999999999998 → 6) tanpa memaksa semua angka jadi bilangan bulat (qty
// pecahan yang memang valid, mis. 2.5, tetap tampil apa adanya).
const fmtQty = (n) => {
  const rounded = Math.round(n * 1000) / 1000;
  return rounded % 1 === 0 ? String(rounded) : String(rounded);
};

// ─────────────────────────────────────────────────────────────────────────────
// POCartItem.jsx
// Padanan CartItem.jsx untuk modul Purchasing — ditambah 2 kontrol yang tidak
// ada di modul lain: badge vendor (klik untuk ganti) dan input harga satuan.
//
// ── LINE AMOUNT ─────────────────────────────────────────────────────────────
// Jumlah baris = lineAmount(item): memakai item.LineTotal kalau user mengetik
// total manual (onLineTotalChange), selain itu Qty × Price. Dihitung langsung
// di render, tidak disimpan terpisah supaya tidak stale. Kalau onLineTotalChange
// tidak diberikan (mis. modul lain / read-only), jumlah tampil sebagai teks.
//
// ── PREVIEW KONVERSI UOM ────────────────────────────────────────────────────
// Kalau item pakai UOM yang BUKAN UOM dasar produk (mis. "6-Pack" bukan
// "pcs"), tampilkan preview "≈ 6 pcs" di bawah nama UOM — dihitung dari
// item.Qty × item.UnitsPerBaseUom. Dihitung dari Qty SAAT INI, jadi tetap
// akurat kalau user mengubah Qty lewat QtyStepper — preview ikut update live.
// ─────────────────────────────────────────────────────────────────────────────
const POCartItem = ({
  item, itemKey, onRemove, onQtyChange, onPriceChange, onUomChange, onVendorClick,
  onLineDescriptionChange, onProductSubstitute, onProductRevert, onLineTotalChange,
}) => {
  const hasVendor = !!item.C_BPartner_ID;

  const isConverted = item.BaseUOM_ID && item.C_UOM_ID !== item.BaseUOM_ID
    && item.UnitsPerBaseUom && item.UnitsPerBaseUom !== 1;
  const convertedQty = isConverted ? item.Qty * item.UnitsPerBaseUom : null;
  const handleUomChange = (_productId, chosenUom) => onUomChange(itemKey, chosenUom);

  // Harga hasil turunan dari total punya banyak desimal (1666,6666666667) —
  // tampilkan dibulatkan 2 desimal supaya tidak "keriting". Nilai aslinya tetap
  // utuh di state; mengetik di kolom ini = override harga (LineTotal dilepas).
  const priceDisplay = item.LineTotal != null
    ? Math.round((item.Price || 0) * 100) / 100
    : item.Price;

  return (
    <div style={{
      background: '#f7f9ff', border: `1px solid ${COLOR.border}`,
      borderRadius: RADIUS.md, padding: '10px', marginBottom: '8px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontWeight: 600, fontSize: '13px', color: COLOR.textDk,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{item.Name}</div>
          <div style={{ fontSize: '11px', color: COLOR.textLt }}>
            <span>{item.UomName || item.C_UOM_Name}</span>
            {/* Dropdown UOM hanya bila ada >1 pilihan. Bila hanya 1, nama UOM sudah tampil di <span>
                di atas — UomSelector akan mencetak ulang teks fallback (mis. "EA") di sebelahnya. */}
            {onUomChange && item.uomOptions?.length > 1 && <UomSelector item={item} onUomChange={handleUomChange} />}
          </div>
          {isConverted && (
            <div style={{ fontSize: '10px', color: COLOR.vendor, fontWeight: 600, marginTop: '1px' }}>
              ≈ {fmtQty(convertedQty)} {item.BaseUOMName || 'unit dasar'}
            </div>
          )}
          {item.isSubstituted && (
            <div style={{ fontSize: '10px', color: COLOR.vendor, fontWeight: 600, marginTop: '2px' }}>
              🔄 Pengganti dari {item.OriginalProductName}
            </div>
          )}
          {/* Ganti produk (substitusi) — hanya utk baris hasil import FPB. Link ke baris FPB
              (sourceRequisitionLineId) TETAP terbawa; beda dgn hapus lalu tambah produk lain. */}
          {onProductSubstitute && item.sourceRequisitionLineId && item.CategoryID && (
            <button
              onClick={() => onProductSubstitute(item, itemKey)}
              style={{
                background: 'none', border: 'none', padding: 0, marginTop: '3px', cursor: 'pointer',
                fontSize: '11px', fontWeight: 600, color: COLOR.primary,
              }}
            >{item.isSubstituted ? '🔄 Ganti lagi' : '🔄 Ganti produk'}</button>
          )}
          {onProductRevert && item.isSubstituted && item.OriginalProductId && (
            <button
              onClick={() => onProductRevert(item, itemKey)}
              style={{
                background: 'none', border: 'none', padding: 0, marginTop: '3px', marginLeft: '10px',
                cursor: 'pointer', fontSize: '11px', fontWeight: 600, color: COLOR.textLt,
              }}
            >Kembalikan produk asli</button>
          )}
        </div>
        <button
          onClick={() => onRemove(itemKey)}
          style={{
            background: COLOR.dangerLt, border: 'none', cursor: 'pointer',
            color: COLOR.danger, fontSize: '13px', padding: '5px 8px',
            borderRadius: RADIUS.sm, flexShrink: 0, lineHeight: 1, height: 'fit-content',
          }}
        >✕</button>
      </div>

      <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          onClick={() => onVendorClick(item, itemKey)}
          style={{
            background: hasVendor ? COLOR.vendorBg : COLOR.dangerLt,
            color: hasVendor ? COLOR.vendor : COLOR.danger,
            border: 'none', borderRadius: RADIUS.sm, padding: '5px 9px',
            fontSize: '11px', fontWeight: 700, cursor: 'pointer',
            maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
        >
          🚚 {hasVendor ? item.VendorName : 'Pilih Vendor'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
          <span style={{ fontSize: '11px', color: COLOR.textLt }}>Rp</span>
          <input
            type="number"
            min="0"
            value={priceDisplay}
            onChange={e => onPriceChange(itemKey, parseFloat(e.target.value) || 0)}
            style={{
              width: '90px', padding: '5px 6px', border: `1px solid ${COLOR.border}`,
              borderRadius: RADIUS.sm, fontSize: '12px', fontWeight: 600, color: COLOR.textDk,
            }}
          />
        </div>

        <QtyStepper value={item.Qty} onChange={q => onQtyChange(itemKey, q)} size="sm" />
      </div>

      {(onLineDescriptionChange || item.Description) && (
        <input
          type="text"
          maxLength={255}
          placeholder="Catatan baris (opsional)"
          value={item.Description || ''}
          readOnly={!onLineDescriptionChange}
          onChange={e => onLineDescriptionChange?.(itemKey, e.target.value)}
          style={{
            width: '100%', boxSizing: 'border-box', marginTop: '8px', padding: '5px 8px',
            border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.sm,
            fontSize: '12px', color: COLOR.textDk, background: '#fff',
          }}
        />
      )}

      <div style={{ textAlign: 'right', marginTop: '6px', fontSize: '12px', fontWeight: 700, color: COLOR.textDk }}>
        {onLineTotalChange ? (
          <LineTotalInput
            value={lineAmount(item)}
            edited={item.LineTotal != null}
            onCommit={(n) => onLineTotalChange(itemKey, n)}
          />
        ) : (
          formatCurrency(lineAmount(item))
        )}
      </div>
    </div>
  );
};

export default POCartItem;
