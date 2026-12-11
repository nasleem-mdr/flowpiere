/** ─────────────────────────────────────────────────────────────────────────────
* useRequisitionsForPO.jsx
*
* ── SISA QTY (OUTSTANDING) FPB → PO ────────────────────────────────────────
* Patokan "sudah di-PO-kan" BUKAN lagi M_RequisitionLine.C_OrderLine_ID (field
* native itu cuma bisa menunjuk 1 baris PO, jadi import parsial — mis. FPB 4,
* di-PO 2 — dianggap selesai). Sekarang patokannya custom field
* C_OrderLine.M_RequisitionLine_ID:
*
*     Sisa = Qty FPB − Σ qty baris PO yang ter-link ke baris FPB itu
*
* - Hanya PO berstatus COUNTED_ORDER_STATUSES yang dihitung (Completed, Closed,
*   Approved, In Progress, Waiting Confirmation/Approval). PO Draft / Voided / Reversed /
*   Not Approved TIDAK menghabiskan sisa → PO di-void, sisa FPB otomatis
*   kembali. Mau Draft ikut dihitung? Tambahkan 'DR' ke konstanta di bawah.
* - Perbandingan dilakukan dalam UOM entered FPB (QtyEntered), bukan base,
*   supaya tetap valid kalau baris PO memakai produk pengganti.
* - Field native M_RequisitionLine.C_OrderLine_ID tetap diisi saat PO complete,
*   tapi cuma informasi — TIDAK dipakai utk menghitung sisa.
* - LEGACY: baris FPB lama yang punya C_OrderLine_ID native tapi TIDAK punya
*   satu pun C_OrderLine ter-link (status apa pun) dianggap sudah lunas (data
*   sebelum migrasi). PO yang di-void tetap meninggalkan baris ter-link, jadi
*   tidak salah dianggap legacy.
*
* ── SUBSTITUSI PRODUK ──────────────────────────────────────────────────────
* Kalau produk di FPB kosong/habis saat bikin PO, user bisa menggantinya dengan
* produk lain dari M_Product_Category yang SAMA dengan produk utama FPB
* (searchSubstituteProducts + substituteLine). Link ke baris FPB tetap dipakai,
* jadi sisa qty tetap terhitung benar.
* Syarat UOM: produk pengganti harus bisa memakai UOM entered baris FPB (UOM
* dasarnya sama, atau ada C_UOM_Conversion-nya) — kalau tidak, substitusi
* ditolak dgn pesan jelas.
* ─────────────────────────────────────────────────────────────────────────────
*/
import { useState, useCallback } from 'react';
import { idempiereApi, fkId, fkLabel } from '@/api/idempiereApi';
import { useProductVendorInfo } from '@/shared/hooks/useProductVendorInfo';
import { useUomConversion } from '@/shared/hooks/useUomConversion';


const APPROVED_STATUSES = ['CO'];

// Status PO yang MENGHABISKAN sisa qty FPB.
const COUNTED_ORDER_STATUSES = ['CO', 'CL', 'AP', 'IP', 'WP'];

// SEMENTARA: log ke console utk tiap baris FPB yang masih dianggap punya sisa —
// menampilkan baris PO ter-link beserta STATUS PO & qty-nya. Set false kalau sudah beres.
const DEBUG_OUTSTANDING = true;

const EPS = 0.0001;
const round4 = (n) => Math.round((Number(n) || 0) * 1e4) / 1e4;
const round6 = (n) => Math.round((Number(n) || 0) * 1e6) / 1e6;

const chunk = (arr, size) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

// bxservice membatasi 100 baris/request (meski $top lebih besar) → loop $skip
// sampai row-count terpenuhi. $orderby wajib supaya paging stabil.
async function fetchAllPages(path) {
  const PAGE = 100;
  const all = [];
  let skip = 0;
  for (;;) {
    const res = await idempiereApi(`${path}&$skip=${skip}`);
    const recs = Array.isArray(res?.records) ? res.records : [];
    all.push(...recs);
    skip += recs.length;
    const total = res?.['row-count'];
    if (recs.length === 0) break;
    if (total != null ? skip >= total : recs.length < PAGE) break;
  }
  return all;
}

// Ambil baris PO (C_OrderLine) yang ter-link ke baris-baris FPB, lalu saring
// hanya yang PO-nya berstatus COUNTED_ORDER_STATUSES.
// Return: {
//   counted:   Map<String(M_RequisitionLine_ID), [{ uomId, qtyEntered, qtyOrdered }]>,
//   linkedAny: Set<String(M_RequisitionLine_ID)>   // ada baris PO ter-link, status APA PUN
// }
async function fetchOrderedByReqLine(reqLineIds) {
  const map = new Map();
  const linkedAny = new Set();
  const debugRows = new Map();   // semua baris ter-link + status PO (utk DEBUG_OUTSTANDING)
  const result = { counted: map, linkedAny, debugRows };
  const ids = [...new Set(reqLineIds)].filter(Boolean);
  if (ids.length === 0) return result;

  const rowChunks = await Promise.all(chunk(ids, 25).map(part => {
    const filter = part.map(id => `M_RequisitionLine_ID eq ${id}`).join(' or ');
    return fetchAllPages(
      `/models/c_orderline?$filter=${filter}` +
      `&$select=C_OrderLine_ID,M_RequisitionLine_ID,C_Order_ID,C_UOM_ID,QtyEntered,QtyOrdered` +
      `&$orderby=C_OrderLine_ID`
    );
  }));
  const rows = rowChunks.flat();
  if (rows.length === 0) return result;
  rows.forEach(r => linkedAny.add(String(fkId(r.M_RequisitionLine_ID))));

  const orderIds = [...new Set(rows.map(r => fkId(r.C_Order_ID)).filter(Boolean))];
  const orderChunks = await Promise.all(chunk(orderIds, 25).map(part => {
    const filter = part.map(id => `C_Order_ID eq ${id}`).join(' or ');
    return fetchAllPages(`/models/c_order?$filter=${filter}&$select=C_Order_ID,DocStatus&$orderby=C_Order_ID`);
  }));
  const statusByOrder = new Map();
  orderChunks.flat().forEach(o => {
    statusByOrder.set(String(o.id ?? fkId(o.C_Order_ID)), o.DocStatus?.id ?? o.DocStatus);
  });

  rows.forEach(r => {
    const status = statusByOrder.get(String(fkId(r.C_Order_ID)));
    const dk = String(fkId(r.M_RequisitionLine_ID));
    if (!debugRows.has(dk)) debugRows.set(dk, []);
    debugRows.get(dk).push({
      C_OrderLine_ID: r.id, C_Order_ID: fkId(r.C_Order_ID), docStatus: status ?? '(tidak terbaca)',
      counted: COUNTED_ORDER_STATUSES.includes(status),
      uomId: fkId(r.C_UOM_ID), qtyEntered: r.QtyEntered, qtyOrdered: r.QtyOrdered,
    });
    if (!COUNTED_ORDER_STATUSES.includes(status)) return;
    const key = String(fkId(r.M_RequisitionLine_ID));
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({
      uomId:      fkId(r.C_UOM_ID),
      qtyEntered: parseFloat(r.QtyEntered ?? 0),
      qtyOrdered: parseFloat(r.QtyOrdered ?? 0),
    });
  });
  return result;
}

// Hitung sisa 1 baris FPB. `line` = { Qty (base), QtyEntered (boleh null), C_UOM_ID, legacyOrdered }.
// hasAnyLink = ada C_OrderLine ter-link ke baris FPB ini (status apa pun).
function computeOutstanding(line, orderedRows, hasAnyLink = false, debugRows = null) {
  const reqEntered = line.QtyEntered ?? line.Qty;
  const reqRate    = reqEntered > 0 ? line.Qty / reqEntered : 1;   // base per 1 unit entered

  const orderedEntered = orderedRows.reduce((sum, r) => {
    const sameUom = String(r.uomId) === String(line.C_UOM_ID);
    // UOM beda (mis. user ganti UOM di cart) → turunkan dari qty base.
    return sum + (sameUom ? r.qtyEntered : (reqRate > 0 ? r.qtyOrdered / reqRate : r.qtyOrdered));
  }, 0);

  // Legacy: sudah ditandai lewat field native, belum ada link custom sama sekali.
  if (line.legacyOrdered && !hasAnyLink) {
    return { reqEntered, reqRate, orderedEntered: reqEntered, outstandingEntered: 0, outstandingBase: 0 };
  }

  let outstandingEntered = round4(reqEntered - orderedEntered);
  if (outstandingEntered < EPS) outstandingEntered = 0;
  if (DEBUG_OUTSTANDING && outstandingEntered > 0) {
    console.warn(
      `[useRequisitionsForPO][DEBUG] baris FPB #${line.M_RequisitionLine_ID} (${line.ProductName}) masih ada sisa ${outstandingEntered}` +
      ` — qty FPB ${reqEntered} (UOM ${line.C_UOM_ID}), terhitung di PO ${round4(orderedEntered)}, native C_OrderLine_ID ${line.legacyOrdered ? 'terisi' : 'kosong'}.` +
      ` Baris PO ter-link:`, debugRows && debugRows.length ? debugRows : '(TIDAK ADA satu pun C_OrderLine ter-link)'
    );
  }
  return {
    reqEntered, reqRate, orderedEntered: round4(orderedEntered),
    outstandingEntered,
    outstandingBase: round6(outstandingEntered * reqRate),
  };
}

export function useRequisitionsForPO() {
  const [requisitions, setRequisitions] = useState([]);
  const [loadingList, setLoadingList]   = useState(false);

  const [selectedLines, setSelectedLines] = useState([]);
  const [loadingLines, setLoadingLines]   = useState(false);
  const [lineError, setLineError]         = useState('');

  const { fetchVendorOptionsBatch, fetchListPrice } = useProductVendorInfo();
  const { fetchUomOptions, toBaseQty } = useUomConversion();

  const fetchLinesRaw = useCallback(async (requisitionId) => {
    const baseSelect = 'M_RequisitionLine_ID,Line,M_Product_ID,C_UOM_ID,Qty,C_BPartner_ID,C_OrderLine_ID,Description';
    try {
      const res = await idempiereApi(
        `/models/m_requisitionline?$filter=M_Requisition_ID eq ${requisitionId}` +
        `&$select=${baseSelect},QtyEntered&$orderby=Line`
      );
      return { records: Array.isArray(res.records) ? res.records : [], hasQtyEntered: true };
    } catch (err) {
      const msg = String(err?.message || '');
      if (!/qtyentered/i.test(msg)) throw err;

      console.warn(
        '[useRequisitionsForPO] Kolom QtyEntered belum tersedia di server ini — ' +
        'fetch ulang TANPA field itu (fallback sementara).'
      );
      const res = await idempiereApi(
        `/models/m_requisitionline?$filter=M_Requisition_ID eq ${requisitionId}` +
        `&$select=${baseSelect}&$orderby=Line`
      );
      return { records: Array.isArray(res.records) ? res.records : [], hasQtyEntered: false };
    }
  }, []);

  // record API → objek baris FPB (belum ada info sisa).
  const parseReqLine = (l, hasQtyEntered) => ({
    M_RequisitionLine_ID: fkId(l.M_RequisitionLine_ID) ?? l.id,
    M_Product_ID:  fkId(l.M_Product_ID),
    ProductName:   fkLabel(l.M_Product_ID) || `Produk #${fkId(l.M_Product_ID)}`,
    C_UOM_ID:      fkId(l.C_UOM_ID),
    UomName:       fkLabel(l.C_UOM_ID) || 'EA',
    Qty:           parseFloat(l.Qty || 0),
    QtyEntered:    hasQtyEntered ? parseFloat(l.QtyEntered ?? l.Qty ?? 0) : null,
    LineBPartnerId:   fkId(l.C_BPartner_ID),
    LineBPartnerName: fkLabel(l.C_BPartner_ID),
    legacyOrdered:    !!fkId(l.C_OrderLine_ID),
  });

  const fetchApprovedRequisitions = useCallback(async ({ search = '' } = {}) => {
    setLoadingList(true);
    try {
      const statusFilter = APPROVED_STATUSES.map(s => `DocStatus eq '${s}'`).join(' or ');
      let filter = `(${statusFilter})`;
      if (search) {
        const safeQ = search.replace(/'/g, "''");
        filter += ` and contains(toupper(DocumentNo),'${safeQ.toUpperCase()}')`;
      }

      const res = await idempiereApi(
        `/models/m_requisition?$select=M_Requisition_ID,DocumentNo,DateDoc,M_Warehouse_ID,DocStatus,TotalLines,Description` +
        `&$filter=${filter}&$orderby=DateDoc desc&$top=50`
      );
      const records = Array.isArray(res.records) ? res.records : [];

      let list = records.map(r => ({
        M_Requisition_ID: fkId(r.M_Requisition_ID) ?? r.id,
        DocumentNo:       r.DocumentNo,
        DateDoc:          r.DateDoc,
        WarehouseName:    fkLabel(r.M_Warehouse_ID),
        DocStatus:        r.DocStatus?.id ?? r.DocStatus,
        TotalLines:       r.TotalLines ?? 0,
        Description:      r.Description || '',
      }));

      if (list.length > 0) {
        // 1) ambil baris tiap FPB
        const withLines = await Promise.all(list.map(async (req) => {
          try {
            const { records: lineRecords, hasQtyEntered } = await fetchLinesRaw(req.M_Requisition_ID);
            return { req, lines: lineRecords.map(l => parseReqLine(l, hasQtyEntered)), ok: true };
          } catch (err) {
            console.error(`[useRequisitionsForPO] gagal ambil line FPB ${req.DocumentNo}:`, err);
            return { req, lines: [], ok: false };
          }
        }));

        // 2) satu kali ambil semua baris PO yang ter-link ke baris-baris FPB tsb
        let ordered = null;
        try {
          ordered = await fetchOrderedByReqLine(
            withLines.flatMap(x => x.lines.map(l => l.M_RequisitionLine_ID))
          );
        } catch (err) {
          console.error('[useRequisitionsForPO] gagal cek C_OrderLine.M_RequisitionLine_ID:', err);
        }

        // 3) hitung jumlah baris yang masih punya sisa. Kalau pengecekan gagal,
        //    FPB tetap ditampilkan (OpenLineCount null) — jangan sembunyikan diam².
        list = withLines
          .map(({ req, lines, ok }) => {
            if (!ok || !ordered) return { ...req, OpenLineCount: null, _queryOk: false };
            const openCount = lines.filter(l => {
              const k = String(l.M_RequisitionLine_ID);
              return computeOutstanding(l, ordered.counted.get(k) || [], ordered.linkedAny.has(k), ordered.debugRows.get(k)).outstandingEntered > 0;
            }).length;
            return { ...req, OpenLineCount: openCount, _queryOk: true };
          })
          .filter(r => !r._queryOk || r.OpenLineCount > 0);
      }

      setRequisitions(list);
      return list;
    } catch (err) {
      console.error('[useRequisitionsForPO] fetchApprovedRequisitions error:', err);
      setRequisitions([]);
      return [];
    } finally {
      setLoadingList(false);
    }
  }, [fetchLinesRaw]);

  // Info produk (UOM dasar ID+NAMA, kategori ID+NAMA) untuk sekumpulan produk.
  // UOM dasar dibutuhkan utk preview konversi di modal (mis. "≈ 6 pcs");
  // kategori dibutuhkan utk daftar produk substitusi.
  const fetchProductInfos = useCallback(async (productIds) => {
    const uniqueIds = [...new Set(productIds)].filter(Boolean);
    if (uniqueIds.length === 0) return {};
    try {
      const filter = uniqueIds.map(id => `M_Product_ID eq ${id}`).join(' or ');
      const res = await idempiereApi(
        `/models/m_product?$filter=${filter}&$select=M_Product_ID,C_UOM_ID,M_Product_Category_ID`
      );
      const records = Array.isArray(res.records) ? res.records : [];
      const map = {};
      records.forEach(r => {
        const pid = fkId(r.M_Product_ID) ?? r.id;
        map[pid] = {
          id:           fkId(r.C_UOM_ID),
          name:         fkLabel(r.C_UOM_ID),
          categoryId:   fkId(r.M_Product_Category_ID),
          categoryName: fkLabel(r.M_Product_Category_ID),
        };
      });
      return map;
    } catch (err) {
      console.error('[useRequisitionsForPO] gagal fetch info produk:', err);
      return {};
    }
  }, []);

  const fetchRequisitionLines = useCallback(async (requisitionId) => {
    if (!requisitionId) return [];
    setLoadingLines(true);
    setLineError('');
    try {
      const { records, hasQtyEntered } = await fetchLinesRaw(requisitionId);
      const allLines = records.map(l => parseReqLine(l, hasQtyEntered));

      // Sisa per baris = Qty FPB − Σ qty baris PO yang ter-link (lihat header file).
      const ordered = await fetchOrderedByReqLine(allLines.map(l => l.M_RequisitionLine_ID));

      const openLinesRaw = allLines
        .map(l => {
          const k = String(l.M_RequisitionLine_ID);
          const o = computeOutstanding(l, ordered.counted.get(k) || [], ordered.linkedAny.has(k), ordered.debugRows.get(k));
          return {
            ...l,
            // Qty/QtyEntered = SISA yang akan diimport (modal & cart memakai ini).
            Qty:        o.outstandingBase,
            QtyEntered: o.outstandingEntered,
            UnitsPerBaseUom:     o.reqRate,          // base per 1 unit entered
            RequestedQtyEntered: o.reqEntered,       // qty asli di FPB
            OrderedQtyEntered:   o.orderedEntered,   // yang sudah di-PO-kan
          };
        })
        .filter(l => l.QtyEntered > 0);

      const productInfoMap = await fetchProductInfos(openLinesRaw.map(l => l.M_Product_ID));
      const openLines = openLinesRaw.map(l => {
        const info = productInfoMap[l.M_Product_ID];
        return {
          ...l,
          BaseUOM_ID:   info?.id ?? l.C_UOM_ID,   // fallback: dianggap C_UOM_ID sudah base
          BaseUOMName:  info?.name ?? l.UomName,  // idem, untuk preview
          CategoryID:   info?.categoryId ?? null, // kategori produk UTAMA (utk substitusi)
          CategoryName: info?.categoryName ?? '',
        };
      });

      const needVendorLookup = openLines.filter(l => !l.LineBPartnerId);
      const vendorMap = await fetchVendorOptionsBatch(needVendorLookup.map(l => l.M_Product_ID));

      const enriched = await Promise.all(openLines.map(async (line) => {
        // Rate konversi base→entered, mis. 200 (1 Drum = 200 Liter).
        // Dipakai untuk menyesuaikan harga, karena M_ProductPrice selalu
        // dalam base UOM produk sedangkan baris FPB bisa pakai UOM lain.
        const rate = line.UnitsPerBaseUom;

        if (line.LineBPartnerId) {
          const { priceStd, priceList } = await fetchListPrice(line.M_Product_ID, line.LineBPartnerId);
          const priceEntered = priceStd * rate;
          return {
            ...line,
            vendorOptions: [{
              C_BPartner_ID: line.LineBPartnerId,
              VendorName:    line.LineBPartnerName,
              Price:         priceEntered,
              PriceListRef:  priceList * rate,
              isCurrent:     true,
            }],
            C_BPartner_ID: line.LineBPartnerId,
            VendorName:    line.LineBPartnerName,
            Price:         priceEntered,
            PriceListRef:  priceList * rate,
          };
        }

        const rawVendorOptions = vendorMap[line.M_Product_ID] || [];
        // Sesuaikan harga TIAP opsi vendor ke UOM entered baris ini juga —
        // supaya kalau user ganti vendor lewat dropdown, harga yang terpasang
        // tetap dalam UOM yang benar (lihat handleVendorSelectChange di modal).
        const vendorOptions = rawVendorOptions.map(v => ({
          ...v,
          Price:        (v.Price ?? 0) * rate,
          PriceListRef: (v.PriceListRef ?? 0) * rate,
        }));
        const def = vendorOptions.find(v => v.isCurrent) || vendorOptions[0] || null;
        return {
          ...line,
          vendorOptions,
          C_BPartner_ID: def?.C_BPartner_ID ?? null,
          VendorName:    def?.VendorName ?? '',
          Price:         def?.Price ?? 0,
          PriceListRef:  def?.PriceListRef ?? 0,
        };
      }));

      setSelectedLines(enriched);
      return enriched;
    } catch (err) {
      console.error('[useRequisitionsForPO] fetchRequisitionLines error:', err);
      setLineError(
        `Gagal memuat line FPB: ${err?.message || 'error tidak diketahui'}. ` +
        `Pastikan kolom C_OrderLine.M_RequisitionLine_ID sudah ada & bisa diakses role ini.`
      );
      setSelectedLines([]);
      return [];
    } finally {
      setLoadingLines(false);
    }
  }, [fetchVendorOptionsBatch, fetchListPrice, fetchLinesRaw, fetchProductInfos]);

  // ── SUBSTITUSI PRODUK ────────────────────────────────────────────────────

  // Cari produk pengganti: kategori SAMA dengan produk utama FPB, aktif &
  // boleh dibeli, selain produk utamanya. Maks 50 hasil (cap server 100).
  const searchSubstituteProducts = useCallback(async ({ categoryId, excludeProductId, search = '' }) => {
    if (!categoryId) return [];

    let base = `M_Product_Category_ID eq ${categoryId} and IsActive eq true and IsPurchased eq true`;
    if (excludeProductId) base += ` and M_Product_ID neq ${excludeProductId}`;

    const run = async (extra) => {
      const res = await idempiereApi(
        `/models/m_product?$filter=${base}${extra}` +
        `&$select=M_Product_ID,Value,Name,C_UOM_ID&$orderby=Name&$top=50`
      );
      return Array.isArray(res.records) ? res.records : [];
    };

    const q = search.trim().replace(/'/g, "''").toUpperCase();
    // Nama & kode dicari lewat 2 query terpisah (hindari filter OR bersarang).
    const batches = q
      ? await Promise.all([
          run(` and contains(toupper(Name),'${q}')`),
          run(` and contains(toupper(Value),'${q}')`),
        ])
      : [await run('')];

    const seen = new Set();
    const out = [];
    batches.flat().forEach(r => {
      const pid = fkId(r.M_Product_ID) ?? r.id;
      if (seen.has(pid)) return;
      seen.add(pid);
      out.push({
        M_Product_ID: pid,
        Value:        r.Value || '',
        Name:         r.Name || `Produk #${pid}`,
        BaseUOM_ID:   fkId(r.C_UOM_ID),
        BaseUOMName:  fkLabel(r.C_UOM_ID),
      });
    });
    return out.sort((a, b) => a.Name.localeCompare(b.Name)).slice(0, 50);
  }, []);

  // Terapkan produk pengganti ke 1 baris. SELALU dihitung dari baris ASLI FPB
  // (line.originalLine) supaya ganti-ganti substitusi tidak menumpuk error, dan
  // supaya kategori yang dipakai tetap kategori produk utama.
  // Return { ok: true, line } atau { ok: false, error }.
  const substituteLine = useCallback(async (line, product) => {
    const orig = line.originalLine ?? line;
    const entered = orig.QtyEntered ?? orig.Qty;

    try {
      // 1) UOM entered FPB harus bisa dipakai produk pengganti.
      let unitsPerEntered = 1;
      if (String(orig.C_UOM_ID) !== String(product.BaseUOM_ID)) {
        const options = await fetchUomOptions(product.M_Product_ID, product.BaseUOM_ID, null);
        const match = (options || []).find(o => String(o.C_UOM_ID) === String(orig.C_UOM_ID));
        if (!match) {
          return {
            ok: false,
            error:
              `"${product.Name}" tidak punya konversi UOM "${orig.UomName}" (UOM dasarnya ` +
              `${product.BaseUOMName || '—'}). Tambahkan C_UOM_Conversion di master produk, ` +
              `atau pilih produk lain.`,
          };
        }
        unitsPerEntered = toBaseQty(1, match);
      }

      // 2) Vendor & harga untuk produk pengganti (harga disesuaikan ke UOM entered).
      const vendorMap = await fetchVendorOptionsBatch([product.M_Product_ID]);
      let vendorOptions = (vendorMap[product.M_Product_ID] || []).map(v => ({
        ...v,
        Price:        (v.Price ?? 0) * unitsPerEntered,
        PriceListRef: (v.PriceListRef ?? 0) * unitsPerEntered,
      }));

      // Pertahankan vendor yang sedang terpilih di baris ini (yang kosong/habis
      // biasanya produknya, bukan vendornya). Kalau vendor itu belum punya
      // harga utk produk pengganti, tetap dipasang dgn harga dari price list-nya.
      let selected = null;
      if (line.C_BPartner_ID) {
        selected = vendorOptions.find(v => String(v.C_BPartner_ID) === String(line.C_BPartner_ID)) || null;
        if (!selected) {
          const { priceStd, priceList } = await fetchListPrice(product.M_Product_ID, line.C_BPartner_ID);
          selected = {
            C_BPartner_ID: line.C_BPartner_ID,
            VendorName:    line.VendorName,
            Price:         (priceStd ?? 0) * unitsPerEntered,
            PriceListRef:  (priceList ?? 0) * unitsPerEntered,
            isCurrent:     false,
          };
          vendorOptions = [selected, ...vendorOptions];
        }
      }
      if (!selected) selected = vendorOptions.find(v => v.isCurrent) || vendorOptions[0] || null;

      return {
        ok: true,
        line: {
          ...orig,
          M_Product_ID:    product.M_Product_ID,
          ProductName:     product.Name,
          BaseUOM_ID:      product.BaseUOM_ID ?? orig.C_UOM_ID,
          BaseUOMName:     product.BaseUOMName || orig.UomName,
          UnitsPerBaseUom: unitsPerEntered,
          Qty:             round6(entered * unitsPerEntered),   // qty base produk pengganti
          QtyEntered:      entered,                             // qty entered TIDAK berubah
          vendorOptions,
          C_BPartner_ID:   selected?.C_BPartner_ID ?? null,
          VendorName:      selected?.VendorName ?? '',
          Price:           selected?.Price ?? 0,
          PriceListRef:    selected?.PriceListRef ?? 0,
          isSubstituted:       true,
          OriginalProductId:   orig.M_Product_ID,
          OriginalProductName: orig.ProductName,
          originalLine:        orig,    // snapshot utk tombol "Kembalikan produk asli"
        },
      };
    } catch (err) {
      console.error('[useRequisitionsForPO] substituteLine error:', err);
      return { ok: false, error: `Gagal memuat data produk pengganti: ${err?.message || 'error tidak diketahui'}` };
    }
  }, [fetchUomOptions, toBaseQty, fetchVendorOptionsBatch, fetchListPrice]);

  return {
    requisitions, loadingList, fetchApprovedRequisitions,
    selectedLines, loadingLines, lineError, fetchRequisitionLines,
    searchSubstituteProducts, substituteLine,
  };
}