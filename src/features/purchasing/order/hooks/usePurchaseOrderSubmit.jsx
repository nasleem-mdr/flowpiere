/** src/features/purchasing/order/hooks/usePurchaseOrderSubmit.jsx 
 * ─────────────────────────────────────────────────────────────────────────────
* src/features/purchasing/order/hooks/usePurchaseOrderSubmit.jsx
*
* MODE NORMAL (editOrderId = null): cart dikelompokan(groupBy) berdasar C_BPartner_ID, 
* sehingga setiap vendor dibuatkan satu C_Order (header) + C_OrderLine (detail) baru.
* 1 klik submit bisa menghasilkan beberapa nomor dokumen PO sekaligus (1 per
* vendor) — sesuai requirement "kalau 1 FPB punya lebih dari 1 vendor, buat PO terpisah".
*
* MODE EDIT (editOrderId diisi): meng-update SATU C_Order yang SUDAH ADA.
* karena proses normal di atas menjamin 1 dokumen PO = 1 vendor, PurchasingList
* juga hanya akan pernah mengirim cart utk edit dari 1 PO / 1 vendor. Maka:
*   - Cart WAJIB berisi 1 vendor saja, dan HARUS vendor yang sama dengan PO
*     yang sedang di-edit (vendor tidak bisa diganti lewat mode edit — kalau
*     butuh vendor lain, batalkan edit & buat PO baru).
*   - Header di-UPDATE (bukan create baru), lines lama dihapus lalu diganti
*     lines baru (pola sama dengan useRequisitionSubmit mode edit).
*   - Line lama yang tidak lagi ada di cart baru dihapus (atau dinonaktifkan +
*     link FPB-nya di-null-kan) → sisa qty FPB-nya otomatis kembali muncul utk
*     di-import ke PO lain, karena sisa dihitung dari link di C_OrderLine.
*
* submitMode ('draft' | 'complete', default 'complete') — SAMA pola dengan
* useRequisitionSubmit.jsx:
*   - 'complete' -> doc-action 'CO' dipanggil setelah data tersimpan.
*   - 'draft'    -> TIDAK ada doc-action yang dipanggil sama sekali -> tetap Drafted.
*
* LINK M_RequisitionLine ↔ C_OrderLine — CUSTOM FIELD C_OrderLine.M_RequisitionLine_ID:
* Link ditulis di SISI PO (C_OrderLine), bukan lagi di M_RequisitionLine.C_OrderLine_ID
* (field native itu hanya bisa menunjuk 1 baris PO → import parsial, mis. FPB 4
* di-PO 2, salah dianggap lunas). Sisa qty FPB dihitung dari Σ qty baris PO yang
* ter-link (lihat useRequisitionsForPO.jsx), dan hanya PO berstatus CO/CL/IP/WP
* yang menghabiskan sisa — jadi PO Draft tidak "mengunci" FPB, dan PO yang di-void
* otomatis mengembalikan sisanya. Link custom ditulis saat baris PO dibuat/diupdate
* (draft maupun complete).
* Field native M_RequisitionLine.C_OrderLine_ID TETAP ikut diisi (→ baris PO terbaru)
* tapi hanya kalau submitMode === 'complete', sebagai informasi; ia di-unmark saat
* baris PO yang ditunjuknya dibuang/diganti di mode edit.
*
* ── UOM ENTERED vs BASE — 2 SUMBER, TERGANTUNG ASAL ITEM ──────────────────
* A) Item dari IMPORT FPB (item.sourceRequisitionLineId ada): QtyOrdered
*    diambil LANGSUNG dari item.BaseQty (sudah dikonversi benar sekali saat
*    FPB disubmit). TIDAK dihitung ulang di sini.
* B) Item MANUAL (tanpa sourceRequisitionLineId): QtyOrdered dihitung via
*    toBaseQty() dari useUomConversion.
* PriceActual, di KEDUA kasus, diturunkan dari rasio qty:
*     PriceActual = (PriceEntered × QtyEntered) ÷ QtyOrdered
*
* ── LineTotal (TOTAL BARIS DIKETIK MANUAL) ─────────────────────────────────
* Kalau item cart punya `LineTotal` (user mengetik total baris di cart), total
* itulah sumber kebenaran: PriceEntered = LineTotal ÷ QtyEntered dan
* PriceActual = LineTotal ÷ QtyOrdered (masing-masing 10 desimal, lihat
* round10()). iDempiere menghitung LineNetAmt = PriceActual × QtyOrdered lalu
* membulatkannya ke presisi mata uang, sehingga hasilnya persis LineTotal
* (mis. 25.000 untuk qty 15, bukan 24.999,99). Di mode edit, perbandingan
* "baris tidak berubah" ikut membandingkan jumlah (LineNetAmt) bila LineTotal
* terisi — toleransi harga < 1 saja tidak cukup untuk mendeteksi perubahan total.
*
* RETURN CONTRACT: submit() mengembalikan { results, hadError }. Setiap entry
* di `results` punya field `status: 'Draft' | 'Completed' | 'Pending Approval'`.
* 'Pending Approval' = doc-action CO sudah dikirim dan PO masuk approval
* workflow (status IP/WP). Ini BUKAN error: PO sudah terbuat dan menunggu
* approver, jadi cart dibersihkan dan tidak ada dialog error. Kalau status IP
* padahal TIDAK ada workflow yang berjalan (Complete gagal, mis. field wajib
* kosong), tetap dilempar sebagai error seperti sebelumnya.
* Tambahan: submit() juga mengembalikan `pendingApproval` (boolean).
*
* ── LAMPIRAN (attachments) — pola sama dgn useRequisitionSubmit.jsx ─────────
* submit(cart, { ..., attachments: File[] }) mengunggah lampiran ke SETIAP
* C_Order yang diproses (mode normal: 1 PO per vendor -> file yang sama
* diunggah ke tiap PO; mode edit: ke PO yang sedang diedit).
* Diunggah SEBELUM doc-action 'CO'/'PR', supaya sudah ada saat workflow
* approval berjalan. Kegagalan lampiran TIDAK menggagalkan PO — dilaporkan
* lewat `results[i].attachmentFailures` ([{ name, error }]) dan digabung ke
* dialog peringatan (hadError: true) bersama matchFailures.
* ─────────────────────────────────────────────────────────────────────────────
*/
import { useState, useCallback } from 'react';
import { idempiereApi, fkId, uploadAttachments } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks';
import { useUomConversion } from '@/shared/hooks/useUomConversion';
import { resolveCurrencyIso } from '@/utils/currency'; 
import { triggerPurchasingRefresh } from '@/features/purchasing/order/hooks/usePurchasingNotification';
import { todayLocalISO, isDateOnly } from '@/utils/dateOnly';
import { lineAmount, round10 } from '@/utils/lineAmount';

const AD_TABLE_C_ORDER = 259;

// Apakah PO ini punya workflow activity yang masih berjalan (menunggu approver)?
// true = ada, false = tidak ada, null = tidak bisa dicek (mis. role tanpa akses).
async function hasOpenWorkflow(orderId) {
  try {
    const res = await idempiereApi(
      `/models/ad_wf_activity?$filter=AD_Table_ID eq ${AD_TABLE_C_ORDER} and Record_ID eq ${orderId} and Processed eq false&$top=1`
    );
    return (res?.records?.length ?? 0) > 0;
  } catch {
    return null;
  }
}

// Unggah lampiran ke 1 C_Order. Tidak pernah melempar error: kegagalan
// dikembalikan sbg [{ name, error }] supaya PO yang sudah terbuat tidak
// ikut dianggap gagal (sama seperti useRequisitionSubmit).
async function uploadOrderAttachments(orderId, files) {
  if (!files || files.length === 0) return [];
  try {
    const failures = await uploadAttachments('c_order', orderId, files);
    return Array.isArray(failures) ? failures : [];
  } catch (err) {
    return files.map(f => ({ name: f.name, error: err?.message || 'Gagal mengunggah' }));
  }
}

// Description C_OrderLine:
//   - kalau user mengisi catatan baris (item.Description) → catatan itu yang dipakai
//     dan MENGGANTIKAN penanda FPB;
//   - kalau kosong dan baris berasal dari FPB → "Ref. FPB Line #N";
//   - selain itu kosong.
// Maks 255 karakter (panjang kolom C_OrderLine.Description).
const buildLineDescription = (item) => {
  const note = String(item.Description ?? '').trim();
  const ref  = item.sourceRequisitionLineId ? `Ref. FPB Line #${item.sourceRequisitionLineId}` : '';
  return (note || ref).slice(0, 255);
};

export function usePurchaseOrderSubmit({ docTypeId, defaultDescription, onError }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { fetchUomOptions, toBaseQty } = useUomConversion();

  // Tandai field NATIVE M_RequisitionLine.C_OrderLine_ID → baris PO terbaru yang
  // memenuhi baris FPB ini. Sifatnya INFORMASI (tampil di window Requisition &
  // dipakai proses native iDempiere); patokan SISA qty tetap custom field
  // C_OrderLine.M_RequisitionLine_ID, jadi import parsial tetap benar walau
  // field native ini cuma bisa menunjuk 1 baris PO.
  const markRequisitionLineOrdered = useCallback(async (requisitionLineId, orderLineId) => {
    try {
      await idempiereApi(`/models/m_requisitionline/${requisitionLineId}`, {
        method: 'PUT',
        body: JSON.stringify({ C_OrderLine_ID: { id: orderLineId } }),
      });
      return true;
    } catch (err) {
      console.error(`[usePurchaseOrderSubmit] gagal update M_RequisitionLine.C_OrderLine_ID #${requisitionLineId}:`, err);
      return false;
    }
  }, []);

  // Tandai native HANYA kalau submitMode === 'complete' (PO draft belum dianggap
  // menindaklanjuti FPB). Dipanggil utk baris PO baru maupun hasil update/tak berubah.
  // Return { ok, name } utk pelaporan matchFailures.
  const linkFpbNative = useCallback(async (item, orderLineId, submitMode) => {
    if (item.sourceRequisitionLineId && submitMode === 'complete') {
      const ok = await markRequisitionLineOrdered(item.sourceRequisitionLineId, orderLineId);
      return { ok, name: `(link FPB) ${item.Name}` };
    }
    return { ok: true, name: item.Name };
  }, [markRequisitionLineOrdered]);

  // Lepas field NATIVE M_RequisitionLine.C_OrderLine_ID — saat edit membuang/mengganti
  // baris PO yang ditunjuk field itu.
  const unmarkRequisitionLineOrdered = useCallback(async (requisitionLineId) => {
    try {
      await idempiereApi(`/models/m_requisitionline/${requisitionLineId}`, {
        method: 'PUT',
        body: JSON.stringify({ C_OrderLine_ID: null }),
      });
      return true;
    } catch (err) {
      console.error(`[usePurchaseOrderSubmit] gagal unmark M_RequisitionLine.C_OrderLine_ID #${requisitionLineId}:`, err);
      return false;
    }
  }, []);

  // Cari objek UOM (untuk toBaseQty) — HANYA dipakai untuk item MANUAL.
  const resolveSelectedUom = useCallback(async (item) => {
    const enteredUomId = parseInt(item.C_UOM_ID);
    const baseUomId    = parseInt(item.BaseUOM_ID || item.C_UOM_ID);
    if (!baseUomId || enteredUomId === baseUomId) return null;

    const options = await fetchUomOptions(item.M_Product_ID, baseUomId, null);
    const match = options.find(o => o.C_UOM_ID === enteredUomId);
    if (!match) {
      console.warn(
        `[usePurchaseOrderSubmit] tidak ditemukan C_UOM_Conversion untuk produk #${item.M_Product_ID} ` +
        `(UOM entered ${enteredUomId} → base ${baseUomId}). Qty tidak dikonversi — CEK MANUAL PO ini.`
      );
      return null;
    }
    return match;
  }, [fetchUomOptions]);

  const resolveQtyOrdered = useCallback(async (item, qtyEntered) => {
    // Item dari FPB / dari PO yang di-load untuk edit: turunkan dari RASIO
    // yang selalu di-update (qty & UOM), bukan dari snapshot BaseQty.
    const ratio = parseFloat(item.UnitsPerBaseUom);
    if (item.sourceRequisitionLineId && ratio > 0) {
      return Math.round(qtyEntered * ratio * 1e6) / 1e6;
    }
  
    // Fallback lama: snapshot BaseQty (hanya kalau rasio tidak tersedia)
    const hasPrecomputedBaseQty =
      item.sourceRequisitionLineId && item.BaseQty != null && !isNaN(parseFloat(item.BaseQty));
    if (hasPrecomputedBaseQty) return parseFloat(item.BaseQty);
  
    const selectedUom = await resolveSelectedUom(item);
    return toBaseQty(qtyEntered, selectedUom);
  }, [resolveSelectedUom, toBaseQty]);

  // Hitung payload C_OrderLine dari 1 item cart — dipakai baik utk INSERT
  // (baris baru) maupun UPDATE (baris lama yang produknya masih sama, cuma
  // qty/harga/uom yang mungkin berubah).
  //
  // Kalau item.LineTotal ada (total diketik manual), harga diturunkan dari total
  // itu supaya LineNetAmt di server = LineTotal persis (lihat header file).
  const buildLinePayload = useCallback(async (item) => {
    const qtyEntered = parseFloat(item.Qty || 0);
    const qtyOrdered = await resolveQtyOrdered(item, qtyEntered);
    const hasTotal   = item.LineTotal != null && Number.isFinite(Number(item.LineTotal));
    const lineTotal  = hasTotal ? Number(item.LineTotal) : null;

    const priceEntered = hasTotal && qtyEntered > 0
      ? round10(lineTotal / qtyEntered)
      : parseFloat(item.Price || 0);
    const priceActual = qtyOrdered > 0
      ? (hasTotal ? round10(lineTotal / qtyOrdered) : (priceEntered * qtyEntered) / qtyOrdered)
      : priceEntered;
    const lineDescription = buildLineDescription(item);
    return {
      C_UOM_ID:     { id: parseInt(item.C_UOM_ID) },
      QtyEntered:   qtyEntered,
      QtyOrdered:   qtyOrdered,
      PriceEntered: priceEntered,
      PriceActual:  priceActual,
      ...(lineDescription ? { Description: lineDescription } : {}),
      // Link ke baris FPB asal (patokan sisa qty FPB). Tidak ada utk item manual.
      ...(item.sourceRequisitionLineId
        ? { M_RequisitionLine_ID: { id: parseInt(item.sourceRequisitionLineId) } }
        : {}),
    };
  }, [resolveQtyOrdered]);

  // Insert 1 C_OrderLine BARU utk 1 item cart — dipakai di mode normal
  // (loop per vendor) dan mode edit (utk produk yang belum ada di PO ini).
  const insertOrderLine = useCallback(async (orderId, orgId, item) => {
    const payload = await buildLinePayload(item);
    const lineRes = await idempiereApi('/models/c_orderline', {
      method: 'POST',
      body: JSON.stringify({
        AD_Org_ID:    { id: orgId },
        C_Order_ID:   { id: orderId },
        M_Product_ID: { id: parseInt(item.M_Product_ID) },
        ...payload,
      }),
    });
    return lineRes.id ?? lineRes.C_OrderLine_ID;
  }, [buildLinePayload]);

  // Update 1 C_OrderLine YANG SUDAH ADA (dipakai HANYA di mode edit, utk
  // produk yang sama persis dengan baris lama — jadi line-nya tidak pernah
  // di-delete sama sekali, menghindari error dependent-record mis. MRP
  // untuk baris yang sebenarnya tidak perlu diubah struktural-nya).
  // Return true bila sukses sepenuhnya; false bila update tetap tersimpan TAPI link FPB lama
  // gagal dilepas (lihat clearReqLink) — pemanggil melaporkannya sebagai peringatan.
  const updateOrderLine = useCallback(async (lineId, item, { clearReqLink = false } = {}) => {
    const payload = await buildLinePayload(item);
    // Saat UPDATE, Description yang dikosongkan user harus ikut terhapus di server.
    //
    // M_RequisitionLine_ID: HANYA dikirim bila ada isinya (link FPB baru/tetap, sudah ada di
    // payload) atau bila link lama memang harus dilepas (clearReqLink). Untuk PO TANPA
    // Requisition kolom ini TIDAK dikirim sama sekali — mengirim `null` membuat server menolak
    // ("Could not convert value null for M_RequisitionLine").
    const body = {
      ...payload,
      Description: payload.Description ?? null,
      ...(clearReqLink ? { M_RequisitionLine_ID: null } : {}),
    };
    try {
      await idempiereApi(`/models/c_orderline/${lineId}`, { method: 'PUT', body: JSON.stringify(body) });
      return true;
    } catch (err) {
      // Server menolak null untuk kolom link → simpan perubahan lain tanpa melepas link.
      if (clearReqLink && /requisitionline|convert value null/i.test(String(err?.message || ''))) {
        console.warn(`[usePurchaseOrderSubmit] link FPB C_OrderLine #${lineId} gagal dilepas, simpan tanpa melepas link:`, err);
        const { M_RequisitionLine_ID: _drop, ...bodyWithoutLink } = body;
        await idempiereApi(`/models/c_orderline/${lineId}`, { method: 'PUT', body: JSON.stringify(bodyWithoutLink) });
        return false;
      }
      throw err;
    }
  }, [buildLinePayload]);

  // Jalankan doc-action (atau tidak) sesuai submitMode, kembalikan {docNo, status}.
  const finalizeOrder = useCallback(async (orderId, submitMode, vendorName) => {
    if (submitMode === 'complete') {
      const completedRes = await idempiereApi(`/models/c_order/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify({ 'doc-action': 'CO' }),
      });
      const finalStatus = completedRes.DocStatus?.id ?? completedRes.DocStatus;
      const docNo = completedRes.DocumentNo || `PO-${orderId}`;
      const failMessage =
        `PO untuk vendor "${vendorName}" (${completedRes.DocumentNo || `#${orderId}`}) gagal di-Complete ` +
        `(status: ${finalStatus || 'tidak diketahui'}). ` +
        `Kemungkinan ada field wajib yang belum terisi (mis. Company Agent) — cek dokumen ini langsung di iDempiere.`;

      let status = 'Completed';
      let statusNote = null;

      if (finalStatus !== 'CO' && finalStatus !== 'CL') {
        if (finalStatus === 'IP' || finalStatus === 'WP') {
          // IP/WP: menunggu approval workflow, ATAU Complete gagal tanpa workflow.
          const waiting = await hasOpenWorkflow(orderId);
          if (waiting === false) throw new Error(failMessage);
          status = 'Pending Approval';
          if (waiting === null) {
            statusNote = 'Status IP — diasumsikan menunggu approval (workflow tidak bisa diverifikasi dari sini).';
          }
        } else {
          throw new Error(failMessage);
        }
      }

      const currencyRef = completedRes.C_Currency_ID
      ?? (await idempiereApi(`/models/c_order/${orderId}?$select=C_Currency_ID`)).C_Currency_ID;
      const currencyIso = await resolveCurrencyIso(currencyRef);
      return { docNo, status, statusNote, currencyIso };
    }
    // draft — tidak ada doc-action sama sekali
    const draftRes = await idempiereApi(`/models/c_order/${orderId}?$select=DocumentNo,DocStatus,C_Currency_ID`);
  const currencyIso = await resolveCurrencyIso(draftRes.C_Currency_ID);
  return { docNo: draftRes.DocumentNo || `PO-${orderId}`, status: 'Draft', currencyIso };
  }, []);

  // Payment Term default vendor: PO_PaymentTerm_ID (syarat bayar pembelian) di
  // C_BPartner; kalau kosong, fallback ke C_PaymentTerm_ID. null kalau tidak ada.
  const fetchVendorPaymentTermId = useCallback(async (vendorId) => {
    try {
      const bp = await idempiereApi(
        `/models/c_bpartner/${vendorId}?$select=PO_PaymentTerm_ID,C_PaymentTerm_ID`
      );
      return (
        fkId(bp?.PO_PaymentTerm_ID) ?? bp?.PO_PaymentTerm_ID?.id ??
        fkId(bp?.C_PaymentTerm_ID)  ?? bp?.C_PaymentTerm_ID?.id ?? null
      );
    } catch (err) {
      console.error(`[usePurchaseOrderSubmit] gagal ambil Payment Term vendor #${vendorId}:`, err);
      return null;
    }
  }, []);

  // paymentTermId: pilihan user di header (berlaku utk semua PO pada submit ini).
  // null = pakai default tiap vendor (dari C_BPartner).
  const submit = useCallback(async (cart, { warehouseId, description, submitMode = 'complete', editOrderId = null, dateOrdered = null, paymentTermId = null, attachments = [] } = {}) => {
    if (cart.length === 0) {
      onError?.('Daftar Purchase Order masih kosong!');
      return { results: null, hadError: true };
    }

    const finalDescription = (description && description.trim()) || defaultDescription;

    const missingVendor = cart.filter(i => !i.C_BPartner_ID);
    if (missingVendor.length > 0) {
      onError?.(
        `${missingVendor.length} produk belum ditentukan vendor-nya:\n` +
        missingVendor.map(i => `• ${i.Name}`).join('\n'),
        'Vendor Belum Lengkap'
      );
      return { results: null, hadError: true };
    }

    // ── Mode edit: cart WAJIB 1 vendor saja ──────────────────────────────
    if (editOrderId) {
      const vendorIds = new Set(cart.map(i => String(i.C_BPartner_ID)));
      if (vendorIds.size > 1) {
        onError?.(
          'Saat mode edit, PO hanya boleh berisi 1 vendor (sesuai PO yang sedang di-edit).\n' +
          'Kalau butuh vendor lain, batalkan edit lalu buat PO baru dari FPB.',
          'Vendor Tidak Konsisten'
        );
        return { results: null, hadError: true };
      }
    }

    const { orgId, clientId, userId } = getLoginInfo();
    if (!orgId || !clientId || !warehouseId) {
      onError?.('Data sesi/gudang tidak lengkap.\nSilakan login kembali.', 'Error');
      return { results: null, hadError: true };
    }

    // Tanggal pemesanan pilihan user (default: hari ini, zona waktu lokal).
    // DateAcct ikut diisi eksplisit supaya sama dengan DateOrdered.
    const orderDateISO = dateOrdered || todayLocalISO();
    if (!isDateOnly(orderDateISO)) {
      onError?.(`Tanggal pemesanan tidak valid: "${orderDateISO}".`, 'Data Belum Lengkap');
      return { results: null, hadError: true };
    }

    setIsSubmitting(true);
    const results = [];
    const matchFailures = [];
    const attachmentFailures = [];   // [{ documentNo, vendorName, name, error }] — gabungan semua PO

    try {
      if (editOrderId) {
        // ══════════════════════════════════════════════════════════════════
        // MODE EDIT — update 1 PO yang sudah ada, 1 vendor terkunci
        // ══════════════════════════════════════════════════════════════════
        const vendorId   = cart[0].C_BPartner_ID;
        const vendorName = cart[0].VendorName;

        const currentOrderRes = await idempiereApi(
          `/models/c_order/${editOrderId}?$select=DocStatus,C_BPartner_ID,C_BPartner_Location_ID`
        );
        const currentStatus  = currentOrderRes?.DocStatus?.id ?? currentOrderRes?.DocStatus ?? null;
        const existingVendorId = fkId(currentOrderRes?.C_BPartner_ID) ?? currentOrderRes?.C_BPartner_ID?.id;

        if (existingVendorId && String(existingVendorId) !== String(vendorId)) {
          throw new Error(
            `PO ini terdaftar untuk vendor lain (ID #${existingVendorId}).\n` +
            `Vendor tidak bisa diganti lewat mode edit — batalkan edit dan buat PO baru kalau perlu vendor berbeda.`
          );
        }

        let vendorLocationId = cart[0].C_BPartner_Location_ID
          || fkId(currentOrderRes?.C_BPartner_Location_ID)
          || currentOrderRes?.C_BPartner_Location_ID?.id;
        if (!vendorLocationId) {
          const locRes = await idempiereApi(
            `/models/c_bpartner_location?$select=C_BPartner_Location_ID&$filter=C_BPartner_ID eq ${vendorId} and IsActive eq true&$top=1`
          );
          const locRecords = Array.isArray(locRes.records) ? locRes.records : [];
          vendorLocationId = locRecords[0] ? (fkId(locRecords[0].C_BPartner_Location_ID) ?? locRecords[0].id) : null;
        }
        if (!vendorLocationId) {
          throw new Error(`Vendor "${vendorName}" tidak memiliki alamat aktif (C_BPartner_Location).\nTambahkan alamat vendor terlebih dahulu di Business Partner.`);
        }

        // ── Ambil lines lama (dengan detail lengkap, utk matching & compare) ─
        // LineNetAmt ikut diambil utk mendeteksi perubahan total baris (lihat isUnchanged).
        const oldLinesRes = await idempiereApi(
          `/models/c_orderline?$filter=C_Order_ID eq ${editOrderId}` +
          `&$select=C_OrderLine_ID,M_Product_ID,C_UOM_ID,QtyEntered,QtyOrdered,PriceEntered,PriceActual,LineNetAmt,Description,M_RequisitionLine_ID`
        );
        const oldLines = Array.isArray(oldLinesRes.records) ? oldLinesRes.records : [];

        // Map productId -> lineId lama, dipakai utk cocokkan tiap item cart
        // ke baris lama (matching BY PRODUK). Baris yang produknya masih
        // sama di-UPDATE DI TEMPAT — TIDAK PERNAH kena DELETE — sehingga
        // baris yang sebenarnya tidak berubah (atau cuma qty/harga yang
        // beda) tidak akan pernah tersandung dependent-record error (mis.
        // Material Requirement Planning) sama sekali.
        const oldLineByProduct = new Map();
        const oldLineDataById  = new Map();
        oldLines.forEach(l => {
          const lineId    = l.id ?? l.C_OrderLine_ID;
          const productId = fkId(l.M_Product_ID) ?? l.M_Product_ID?.id;
          if (productId != null) oldLineByProduct.set(String(productId), lineId);
          oldLineDataById.set(String(lineId), l);
        });

        // LEGACY: FPB yang masih ter-link lewat field NATIVE
        // (M_RequisitionLine.C_OrderLine_ID) ke tiap baris lama. Link baru ada
        // di C_OrderLine.M_RequisitionLine_ID (ikut ter-select di oldLines);
        // lookup ini hanya utk membersihkan data lama supaya FPB-nya tidak
        // terkunci selamanya setelah baris PO-nya diganti/dibuang.
        let reqLineByOrderLine = new Map();
        if (oldLines.length > 0) {
          const oldLineIds = oldLines.map(l => l.id ?? l.C_OrderLine_ID);
          const filterStr = oldLineIds.map(id => `C_OrderLine_ID eq ${id}`).join(' or ');
          const linkedRes = await idempiereApi(
            `/models/m_requisitionline?$filter=${filterStr}&$select=M_RequisitionLine_ID,C_OrderLine_ID`
          );
          const linkedReqLines = Array.isArray(linkedRes.records) ? linkedRes.records : [];
          linkedReqLines.forEach(rl => {
            const olId = fkId(rl.C_OrderLine_ID) ?? rl.C_OrderLine_ID?.id;
            if (olId != null) reqLineByOrderLine.set(String(olId), rl.id ?? rl.M_RequisitionLine_ID);
          });
        }

        // ── Update header ──────────────────────────────────────────────
        await idempiereApi(`/models/c_order/${editOrderId}`, {
          method: 'PUT',
          body: JSON.stringify({
            M_Warehouse_ID:          { id: parseInt(warehouseId) },
            C_BPartner_Location_ID:  { id: parseInt(vendorLocationId) },
            DateOrdered:             orderDateISO,
            DateAcct:                orderDateISO,
            Description:             finalDescription,
            // Mode edit: hanya diubah kalau ada Payment Term terpilih; kalau tidak, biarkan nilai lama.
            ...(paymentTermId ? { C_PaymentTerm_ID: { id: parseInt(paymentTermId) } } : {}),
          }),
        });

        // ── Proses tiap item cart: UPDATE baris lama yg produknya cocok,
        //    INSERT baris baru kalau produknya belum ada di PO ini ───────
        const matchedOldLineIds = new Set();
        for (const item of cart) {
          const productKey     = String(parseInt(item.M_Product_ID));
          const existingLineId = oldLineByProduct.get(productKey);

          if (existingLineId != null && !matchedOldLineIds.has(existingLineId)) {
            matchedOldLineIds.add(existingLineId);

            // LEGACY: kalau baris ini masih ter-link (field native) ke FPB LAIN
            // (bukan yang dibawa item cart ini), lepas dulu link native-nya.
            // Link custom yang baru otomatis ditimpa lewat PUT di bawah.
            const oldReqLineId = reqLineByOrderLine.get(String(existingLineId));
            if (oldReqLineId && String(oldReqLineId) !== String(item.sourceRequisitionLineId || '')) {
              const ok = await unmarkRequisitionLineOrdered(oldReqLineId);
              if (!ok) matchFailures.push(`(unmark) FPB line #${oldReqLineId}`);
            }

            // ── Bandingkan dgn data lama — SKIP PUT sama sekali kalau persis
            // sama (qty/uom/harga/total tidak berubah). Ini yang dimaksud "delete/
            // update baru jalan kalau memang ada perubahan" — baris yang
            // benar-benar tidak diapa-apakan user TIDAK disentuh sama sekali.
            const oldData         = oldLineDataById.get(String(existingLineId));
            const newQtyEntered   = parseFloat(item.Qty || 0);
            const newUomId        = parseInt(item.C_UOM_ID);
            const newPriceEntered = parseFloat(item.Price || 0);
            const oldQtyEntered   = parseFloat(oldData?.QtyEntered ?? oldData?.QtyOrdered ?? 0);
            const oldUomId        = fkId(oldData?.C_UOM_ID) ?? oldData?.C_UOM_ID?.id;
            const oldPriceEntered = parseFloat(oldData?.PriceEntered ?? oldData?.PriceActual ?? 0);

            const oldDescription = String(oldData?.Description ?? '').trim();
            const newDescription = buildLineDescription(item);
            const oldLinkId = fkId(oldData?.M_RequisitionLine_ID) ?? oldData?.M_RequisitionLine_ID?.id ?? null;

            // Total baris: toleransi harga < 1 saja TIDAK cukup mendeteksi perubahan total
            // (mis. 25.000 → 24.999 pada qty 15 hanya menggeser harga ±0,07). Bila user
            // mengetik total (LineTotal), bandingkan jumlahnya langsung dgn LineNetAmt lama.
            // Tanpa LineTotal, perilaku lama dipertahankan (LineNetAmt di server dibulatkan
            // ke presisi mata uang, jadi membandingkannya dgn Qty × Price bisa memberi
            // "berubah" palsu).
            const oldNet     = parseFloat(oldData?.LineNetAmt ?? 0);
            const amountSame = item.LineTotal == null || Math.abs(oldNet - lineAmount(item)) < 0.005;

            const isUnchanged =
              oldDescription === newDescription &&
              String(oldLinkId ?? '') === String(item.sourceRequisitionLineId ?? '') &&
              Math.abs(oldQtyEntered - newQtyEntered) < 0.0001 &&
              Number(oldUomId) === Number(newUomId) &&
              Math.abs(oldPriceEntered - newPriceEntered) < 1 && // toleransi kecil pembulatan rupiah
              amountSame;

            // Link FPB sudah ikut dibandingkan di isUnchanged, jadi baris yang
            // benar-benar tidak berubah tetap tidak disentuh sama sekali.
            if (!isUnchanged) {
              // Lepas link FPB lama HANYA bila line ini memang pernah ter-link dan item
              // sekarang tidak lagi membawa FPB. PO tanpa Requisition tidak mengirim apa-apa.
              const clearReqLink = !!oldLinkId && !item.sourceRequisitionLineId;
              const linkOk = await updateOrderLine(existingLineId, item, { clearReqLink });
              if (!linkOk) matchFailures.push(`(lepas link FPB) Line ID #${existingLineId} — perlu dicek manual di iDempiere`);
            }
            // Field native ikut dipastikan (juga utk baris yang tidak berubah, mis.
            // PO sebelumnya draft & baru sekarang di-complete).
            const nat = await linkFpbNative(item, existingLineId, submitMode);
            if (!nat.ok) matchFailures.push(nat.name);
          } else {
            const newLineId = await insertOrderLine(editOrderId, orgId, item);
            const nat = await linkFpbNative(item, newLineId, submitMode);
            if (!nat.ok) matchFailures.push(nat.name);
          }
        }

        // ── Baris lama yang produknya SUDAH TIDAK ADA di cart baru ───────
        // → coba dihapus. Kalau gagal (dependent record, mis. MRP), FALLBACK
        // nonaktifkan & nolkan qty-nya (bukan abort seluruh proses edit) —
        // supaya 1 baris bermasalah tidak memblokir seluruh perubahan lain.
        const linesToRemove = oldLines
          .map(l => l.id ?? l.C_OrderLine_ID)
          .filter(id => !matchedOldLineIds.has(id));

        for (const lineId of linesToRemove) {
          const reqLineId = reqLineByOrderLine.get(String(lineId));
          // Link custom FPB pada line yang akan dinonaktifkan (kalau ada) — hanya itu yang perlu dilepas.
          const removedOldData = oldLineDataById.get(String(lineId));
          const removedLinkId = fkId(removedOldData?.M_RequisitionLine_ID) ?? removedOldData?.M_RequisitionLine_ID?.id ?? null;
          let removed = false;
          try {
            await idempiereApi(`/models/c_orderline/${lineId}`, { method: 'DELETE' });
            removed = true;
          } catch (err) {
            console.error(`[usePurchaseOrderSubmit] gagal hapus C_OrderLine #${lineId}, coba nonaktifkan:`, err);
            try {
              await idempiereApi(`/models/c_orderline/${lineId}`, {
                method: 'PUT',
                body: JSON.stringify({
                  IsActive:    false,
                  QtyEntered:  0,
                  QtyOrdered:  0,
                  // Lepas link supaya sisa FPB tidak ikut terhitung — HANYA bila line ini memang
                  // ter-link (null untuk line tanpa Requisition ditolak server).
                  ...(removedLinkId ? { M_RequisitionLine_ID: null } : {}),
                  Description: 'Dihapus dari edit (baris dipertahankan sistem krn ada data terkait, mis. MRP, yg mencegah delete)',
                }),
              });
              removed = true;
            } catch (err2) {
              console.error(`[usePurchaseOrderSubmit] gagal nonaktifkan C_OrderLine #${lineId} juga:`, err2);
              matchFailures.push(`(gagal dihapus) Line ID #${lineId} — perlu dicek manual di iDempiere`);
            }
          }
          if (removed && reqLineId) {
            const ok = await unmarkRequisitionLineOrdered(reqLineId);
            if (!ok) matchFailures.push(`(unmark) FPB line #${reqLineId}`);
          }
        }

        // ── Lampiran: diunggah SEBELUM doc-action 'PR'/'CO' supaya sudah ada
        //    saat workflow approval berjalan ───────────────────────────────
        const editAttachFailures = await uploadOrderAttachments(editOrderId, attachments);

        // ── Reset workflow kalau status lama NA (hanya relevan utk complete) ──
        if (currentStatus === 'NA' && submitMode === 'complete') {
          await idempiereApi(`/models/c_order/${editOrderId}`, {
            method: 'PUT',
            body: JSON.stringify({ 'doc-action': 'PR' }),
          });
        }

        // ── Complete / draft ─────────────────────────────────────────────
        const { docNo, status, statusNote, currencyIso } = await finalizeOrder(editOrderId, submitMode, vendorName);
        results.push({
          documentNo: docNo,
          status,
          statusNote,
          currencyIso, 
          vendorName,
          date: new Date().toLocaleString('id-ID'),
          items: [...cart],
          total: cart.reduce((s, i) => s + lineAmount(i), 0),
          attachmentFailures: editAttachFailures,
        });
        editAttachFailures.forEach(f => attachmentFailures.push({ documentNo: docNo, vendorName, ...f }));

      } else {
        // ══════════════════════════════════════════════════════════════════
        // MODE NORMAL — group-by-vendor, bikin PO baru per vendor
        // ══════════════════════════════════════════════════════════════════
        const groups = new Map();
        cart.forEach(item => {
          const key = item.C_BPartner_ID;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(item);
        });

        for (const [vendorId, items] of groups.entries()) {
          const vendorName = items[0].VendorName;

          let vendorLocationId = items[0].C_BPartner_Location_ID;
          if (!vendorLocationId) {
            const locRes = await idempiereApi(
              `/models/c_bpartner_location?$select=C_BPartner_Location_ID&$filter=C_BPartner_ID eq ${vendorId} and IsActive eq true&$top=1`
            );
            const locRecords = Array.isArray(locRes.records) ? locRes.records : [];
            vendorLocationId = locRecords[0] ? (fkId(locRecords[0].C_BPartner_Location_ID) ?? locRecords[0].id) : null;
          }
          if (!vendorLocationId) {
            throw new Error(`Vendor "${vendorName}" tidak memiliki alamat aktif (C_BPartner_Location).\nTambahkan alamat vendor terlebih dahulu di Business Partner.`);
          }

          const termId = paymentTermId ?? (await fetchVendorPaymentTermId(vendorId));

          const headerRes = await idempiereApi('/models/c_order', {
            method: 'POST',
            body: JSON.stringify({
              AD_Client_ID:           { id: clientId },
              AD_Org_ID:              { id: orgId },
              C_DocType_ID:           { id: docTypeId },
              C_DocTypeTarget_ID:     { id: docTypeId },
              C_BPartner_ID:          { id: parseInt(vendorId) },
              C_BPartner_Location_ID: { id: parseInt(vendorLocationId) },
              M_Warehouse_ID:         { id: parseInt(warehouseId) },
              DateOrdered:            orderDateISO,
              DateAcct:               orderDateISO,
              IsSOTrx:                false,
              Description:            finalDescription,
              IsActive:               true,
              ...(termId ? { C_PaymentTerm_ID: { id: parseInt(termId) } } : {}),
              ...(userId ? { SalesRep_ID: { id: parseInt(userId) } } : {}),
            }),
          });
          const orderId = headerRes.id ?? headerRes.C_Order_ID;
          if (!orderId) throw new Error(`Gagal membuat header PO untuk vendor "${vendorName}".`);

          for (const item of items) {
            const newLineId = await insertOrderLine(orderId, orgId, item);
            const nat = await linkFpbNative(item, newLineId, submitMode);
            if (!nat.ok) matchFailures.push(nat.name);
          }

          // Lampiran diunggah SEBELUM doc-action 'CO' di finalizeOrder.
          const poAttachFailures = await uploadOrderAttachments(orderId, attachments);

          const { docNo, status, statusNote, currencyIso } = await finalizeOrder(orderId, submitMode, vendorName);

          results.push({
            documentNo: docNo,
            status,
            statusNote,
            currencyIso,   // ⬅️ baru
            vendorName,
            date: new Date().toLocaleString('id-ID'),
            items,
            total: items.reduce((s, i) => s + lineAmount(i), 0),
            attachmentFailures: poAttachFailures,
          });
          poAttachFailures.forEach(f => attachmentFailures.push({ documentNo: docNo, vendorName, ...f }));
        }
      }

      const pendingApproval = results.some(r => r.status === 'Pending Approval');

      if (matchFailures.length > 0 || attachmentFailures.length > 0) {
        const sections = [];
        if (matchFailures.length > 0) {
          sections.push(
            `${matchFailures.length} baris perlu dicek manual (link status FPB dan/atau baris yang gagal dihapus):\n` +
            matchFailures.map(n => `• ${n}`).join('\n')
          );
        }
        if (attachmentFailures.length > 0) {
          sections.push(
            `${attachmentFailures.length} lampiran gagal diunggah:\n` +
            attachmentFailures.map(f => `• ${f.documentNo} — ${f.name}: ${f.error}`).join('\n') +
            `\nUnggah ulang lewat window Purchase Order di iDempiere.`
          );
        }
        onError?.(
          `PO berhasil diproses, tapi ada peringatan yang perlu dicek manual:\n\n` +
          sections.join('\n\n') +
          `\n\nIni tidak mempengaruhi PO/baris lain yang sudah berhasil dibuat atau diupdate.`,
          'Peringatan: Perlu Dicek Manual'
        );
        return { results, hadError: true, pendingApproval, attachmentFailures };
      }

      return { results, hadError: false, pendingApproval, attachmentFailures };
    } catch (err) {
      onError?.(
        `Gagal memproses Purchase Order:\n\n${err.message}` +
        (results.length > 0
          ? `\n\n${results.length} PO SUDAH berhasil diproses sebelum error ini terjadi:\n` +
            results.map(r => `• ${r.documentNo} (${r.vendorName})`).join('\n')
          : ''),
        'Error'
      );
      return { results: results.length > 0 ? results : null, hadError: true };
    } finally {
      setIsSubmitting(false);
    }
  }, [docTypeId, defaultDescription, onError, insertOrderLine, updateOrderLine, linkFpbNative, finalizeOrder, unmarkRequisitionLineOrdered, fetchVendorPaymentTermId]);
  triggerPurchasingRefresh();
  return { submit, isSubmitting };
}
