// src/utils/lineAmount.js
//
// Jumlah baris (line amount) dengan dukungan "total yang diketik manual".
//
// Masalah: Qty 15 × harga satuan 1.666,6666667 tidak pernah persis 25.000.
// Solusi: kalau user mengetik total (item.LineTotal), total itulah yang
// jadi sumber kebenaran, dan harga satuan diturunkan darinya.

const PRICE_SCALE = 1e10; // kolom PriceActual/PriceEntered di iDempiere menyimpan ±10 desimal

export const round10 = (n) => Math.round((Number(n) || 0) * PRICE_SCALE) / PRICE_SCALE;

// Harga satuan dari total yang diketik. Qty 0 → 0 (hindari Infinity/NaN).
export const priceFromTotal = (total, qty) => {
  const q = Number(qty) || 0;
  return q > 0 ? round10((Number(total) || 0) / q) : 0;
};

// Jumlah baris: pakai LineTotal kalau ada, kalau tidak Qty × Price.
export const lineAmount = (item) => {
  if (item?.LineTotal != null && Number.isFinite(Number(item.LineTotal))) {
    return Number(item.LineTotal);
  }
  return (Number(item?.Qty) || 0) * (Number(item?.Price) || 0);
};

// Parse input angka gaya Indonesia: "25.000", "25000", "25.000,50", "1666,67".
// Return null kalau tidak valid.
export const parseNumberID = (raw) => {
  let s = String(raw ?? '').replace(/[^\d.,-]/g, '').trim();
  if (!s) return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');          // titik = ribuan, koma = desimal
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');                            // "25.000" = dua puluh lima ribu
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};
