// src/features/banking/payment/utils/generatePaymentVendorPDF.jsx
// PDF "BUKTI PENGELUARAN BANK" (C_Payment, IsReceipt = false) — mengikuti form FORM.06-FIN-REV:B.
//   • Tabel atas  : No | Penjelasan (Description invoice) | Invoice (DocumentNo) | Jumlah
//                   + baris "(-)" untuk potongan/charge, lalu JUMLAH (= Net yang dibayar)
//   • Terbilang   : kotak terbilang
//   • Approval    : Cheque/Bilyet Giro | Dibuat | Disetujui | Diketahui | Diterima (kolom TTD dikosongkan)
//   • Jurnal Pembukuan : hanya kerangka kolom, diisi manual setelah dicetak
// Seluruh koordinat ditulis dalam "px desain" (lebar acuan 786) lalu diskalakan ke A4.
import jsPDF from "jspdf";
import { idempiereApi, fkId } from "@/api/idempiereApi";
import { amountInWords, AMOUNT_LABEL } from "@/utils";
import { TUV_LOGO_DATA_URL, TUV_LOGO_RATIO } from "@/utils/pdf/tuvLogo";

// ── Pengaturan form ─────────────────────────────────────────────────────
const DOC_PREFIX = "BK. ";                 // tampil di bawah kotak tahun: "BK. <No Payment>"
const FORM_CODE = "FORM.06 - FIN - REV : B";
const SHOW_PCT_ROW = true;                 // baris "%" di atas JUMLAH (ada di form asli)
const APPROVAL_LABELS = ["Dibuat Oleh,", "Disetujui Oleh,", "Diketahui Oleh,", "Diterima Oleh,"];

const STATUS_MAP = {
  DR: "Draft",
  IP: "Dalam Proses Approval",
  CO: "Selesai / Disetujui",
  CL: "Ditutup",
  VO: "Dibatalkan",
  RE: "Di-reverse",
  NA: "Ditolak",
};

const TENDER_LABELS = {
  X: "Cash",
  D: "Transfer",
  K: "Kartu Kredit",
  C: "Cheque",
  T: "Direct Debit",
};

// ── Geometri desain (px, lebar acuan 786) ───────────────────────────────
const DW = 786;
const X0 = 45;
const X1 = 755;
const CX = [45, 91, 509, 615, 755];                 // NO | PENJELASAN | INVOICE | JUMLAH
const AX = [45, 195, 333, 472, 611, 755];           // kolom approval
const JX = [45, 158, 473, 508, 615, 755];           // kolom jurnal
const ROW_H = 22.4;
const MIN_ROWS = 13;
const JOURNAL_ROWS = 13;

const idOf = (fk) => Number(fkId(fk) ?? fk?.id ?? fk);

const getImageSize = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = src;
  });

const imageFormat = (dataUrl) => (/^data:image\/jpe?g/i.test(dataUrl) ? "JPEG" : "PNG");

// "2026-11-13" → Date lokal (hindari geser hari akibat zona waktu UTC)
const parseLocalDate = (d) => {
  if (!d) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
  const dt = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(d);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

// Invoice yang dilunasi payment ini: C_PaymentAllocate → C_AllocationLine → C_Invoice_ID di header.
async function loadPaidInvoices(paymentId, header, shareByInvoice = new Map()) {
  let rows = [];
  try {
    const r = await idempiereApi(
      `/models/c_paymentallocate?$filter=C_Payment_ID eq ${paymentId}&$select=C_Invoice_ID,Amount`
    );
    rows = (r.records || []).map((x) => ({ invoice: x.C_Invoice_ID, amount: x.Amount }));
  } catch (err) {
    console.warn("[generatePaymentVendorPDF] c_paymentallocate:", err.message);
  }

  if (!rows.length) {
    try {
      const r = await idempiereApi(
        `/models/c_allocationline?$filter=C_Payment_ID eq ${paymentId}&$select=C_Invoice_ID,Amount`
      );
      rows = (r.records || [])
        .filter((x) => x.C_Invoice_ID)
        .map((x) => ({ invoice: x.C_Invoice_ID, amount: x.Amount }));
    } catch (err) {
      console.warn("[generatePaymentVendorPDF] c_allocationline:", err.message);
    }
  }

  if (!rows.length && header.C_Invoice_ID) {
    rows = [{ invoice: header.C_Invoice_ID, amount: header.PayAmt }];
  }
  // Invoice yang seluruhnya tertutup potongan tidak punya baris C_PaymentAllocate
  const listed = new Set(rows.map((r) => idOf(r.invoice)));
  shareByInvoice.forEach((_, id) => {
    if (!listed.has(id)) rows.push({ invoice: { id }, amount: 0 });
  });
  if (!rows.length) return [];

  const ids = [...new Set(rows.map((r) => idOf(r.invoice)).filter(Boolean))];
  const invMap = new Map();
  if (ids.length) {
    const cond = ids.map((i) => `C_Invoice_ID eq ${i}`).join(" or ");
    const r = await idempiereApi(
      `/models/c_invoice?$filter=${cond}&$select=DocumentNo,DateInvoiced,GrandTotal,Description`
    );
    (r.records || []).forEach((inv) => invMap.set(Number(inv.id ?? inv.C_Invoice_ID), inv));
  }

  return rows.map((r) => {
    const inv = invMap.get(idOf(r.invoice));
    const paid = Number(r.amount) || 0;
    const share = shareByInvoice.get(idOf(r.invoice)) || 0;
    return {
      documentNo: inv?.DocumentNo || r.invoice?.identifier || "-",
      description: (inv?.Description || "").trim(),
      date: inv?.DateInvoiced,
      invoiceTotal: inv?.GrandTotal,
      paid,
      gross: paid + share, // Outstanding yang dilunasi = dibayar tunai + potongan
    };
  });
}

// Allocation charge yang dibuat usePayReceipt (langkah 4). Pencarian lewat
// Description — harus sama dengan teks di usePayReceipt.
async function loadChargeAllocation(docNo) {
  const empty = { charges: [], shareByInvoice: new Map() };
  if (!docNo) return empty;
  try {
    const h = await idempiereApi(
      `/models/c_allocationhdr?$filter=Description eq 'Potongan/charge pembayaran ${docNo}' and DocStatus eq 'CO'` +
        `&$select=C_AllocationHdr_ID`
    );
    const hdrId = h.records?.[0]?.id ?? h.records?.[0]?.C_AllocationHdr_ID;
    if (!hdrId) return empty;

    const l = await idempiereApi(
      `/models/c_allocationline?$filter=C_AllocationHdr_ID eq ${hdrId}&$select=C_Invoice_ID,C_Charge_ID,Amount`
    );
    const charges = [];
    const shareByInvoice = new Map();
    (l.records || []).forEach((x) => {
      const amt = Math.abs(Number(x.Amount) || 0); // abs: tanda +/- tidak berpengaruh
      if (x.C_Charge_ID) {
        charges.push({ name: x.C_Charge_ID.identifier || "Charge", amount: amt });
      } else if (x.C_Invoice_ID) {
        const id = idOf(x.C_Invoice_ID);
        shareByInvoice.set(id, (shareByInvoice.get(id) || 0) + amt);
      }
    });
    return { charges, shareByInvoice };
  } catch (err) {
    console.warn("[generatePaymentVendorPDF] allocation charge:", err.message);
    return empty;
  }
}

// options: { lang: 'id' | 'en', currency: 'IDR' | 'USD' | ... } (keduanya opsional)
export async function generatePaymentVendorPDF(paymentId, documentNo, orgInfo, options = {}) {
  const { lang = "id", currency } = options;

  // ── Data ────────────────────────────────────────────────────────────
  const header = await idempiereApi(
    `/models/c_payment/${paymentId}` +
      `?$select=DocumentNo,DateTrx,Created,Description,DocStatus,CreatedBy,C_BPartner_ID,C_BankAccount_ID,` +
      `C_Currency_ID,C_Invoice_ID,PayAmt,TenderType`
  );

  const docNo = header.DocumentNo || documentNo;
  const { charges: chargeLines, shareByInvoice } = await loadChargeAllocation(docNo);
  const paidInvoices = await loadPaidInvoices(paymentId, header, shareByInvoice);

  const statusCode = header.DocStatus?.id ?? header.DocStatus;
  const payAmt = Number(header.PayAmt) || 0; // = Net yang keluar dari bank

  const rawCurrency = String(header.C_Currency_ID?.identifier || "").trim();
  const currencyCode =
    currency || (/^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : "IDR");
  const isIDR = currencyCode === "IDR";
  const decimals = isIDR ? 0 : 2;
  const prefix = isIDR ? "Rp" : currencyCode;
  const fmt = (n) =>
    new Intl.NumberFormat(isIDR ? "id-ID" : "en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(Number(n) || 0);

  const words = amountInWords(payAmt, { lang, currency: currencyCode, decimals });
  const sayLabel = lang === "en" ? "In Words" : (AMOUNT_LABEL?.[lang] || "Terbilang");

  const trxDate = parseLocalDate(header.DateTrx);
  const dateLong = trxDate
    ? trxDate.toLocaleDateString(lang === "en" ? "en-GB" : "id-ID", { day: "numeric", month: "long", year: "numeric" })
    : "";
  const yearText = trxDate ? String(trxDate.getFullYear()) : "";

  const partnerName = header.C_BPartner_ID?.identifier || "-";
  // Identifier bank account: "NAMA BANK_NAMA BANK_NO REK" → ambil nama bank saja
  const bankName = String(header.C_BankAccount_ID?.identifier || "-").split("_")[0].trim() || "-";
  const tenderId = header.TenderType?.id ?? header.TenderType;
  const tenderLabel = TENDER_LABELS[tenderId] || header.TenderType?.identifier || "-";

  // ── Dokumen & skala ─────────────────────────────────────────────────
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const k = pageW / DW;
  const p = (v) => v * k;
  const hLine = (x1, x2, y) => doc.line(p(x1), p(y), p(x2), p(y));
  const vLine = (x, y1, y2) => doc.line(p(x), p(y1), p(x), p(y2));
  // Kecilkan font sampai teks muat di lebar maxW (pt)
  const fitFont = (text, maxW, size, min = 6.5) => {
    let s = size;
    doc.setFontSize(s);
    while (s > min && doc.getTextWidth(text) > maxW) {
      s -= 0.5;
      doc.setFontSize(s);
    }
    return s;
  };

  doc.setDrawColor(0, 0, 0).setTextColor(0, 0, 0).setLineWidth(1.1);

  // ── Item tabel atas: invoice, lalu potongan/charge ──────────────────
  doc.setFont("helvetica", "normal").setFontSize(10);
  const descW = p(CX[2] - CX[1] - 12);

  const rawItems = paidInvoices.length
    ? [
        ...paidInvoices.map((inv, i) => ({
          no: String(i + 1),
          desc: inv.description || `Pembayaran invoice ${inv.documentNo}`,
          invoice: inv.documentNo,
          amount: fmt(inv.gross),
        })),
        ...chargeLines.map((c) => ({
          no: "(-)",
          desc: String(c.name).replace(/^\d+_/, "").trim(), // buang kode akun: "22120_Utang PPh 23" → "Utang PPh 23"
          invoice: "",
          amount: `(${fmt(c.amount)})`,
        })),
      ]
    : [{ no: "1", desc: header.Description || "Pembayaran", invoice: "", amount: fmt(payAmt) }];

  const items = rawItems.map((it) => {
    const lines = doc.splitTextToSize(it.desc, descW).slice(0, 2); // maks 2 baris per item
    return { ...it, lines, units: lines.length };
  });
  const totalUnits = items.reduce((s, it) => s + it.units, 0);
  const dataRows = Math.max(MIN_ROWS, totalUnits);

  // ── Tata letak vertikal (px desain) — baris jurnal berkurang bila item banyak ──
  const layoutFor = (jRows) => {
    const tHead = 182;
    const tHeadH = 21;
    const rowsTop = tHead + tHeadH;
    const pctTop = rowsTop + dataRows * ROW_H;
    const sumTop = pctTop + ROW_H;
    const tblBottom = sumTop + ROW_H;
    const sayTop = tblBottom + 2;
    const sayH = 43;
    const apprTop = sayTop + sayH + 7;
    const apprH = 106;
    const apprBottom = apprTop + apprH;
    const jTitleY = apprBottom + 19;
    const jTop = apprBottom + 27;
    const jHeadH = 22;
    const jRowsTop = jTop + jHeadH;
    const jBottom = jRowsTop + jRows * ROW_H;
    return {
      tHead, tHeadH, rowsTop, pctTop, sumTop, tblBottom, sayTop, sayH,
      apprTop, apprH, apprBottom, jTitleY, jTop, jHeadH, jRowsTop, jBottom,
      bottom: jBottom + 20,
    };
  };
  const limitPx = pageH / k - 24;
  let jRows = JOURNAL_ROWS;
  let L = layoutFor(jRows);
  while (L.bottom > limitPx && jRows > 3) {
    jRows -= 1;
    L = layoutFor(jRows);
  }

  // ── 1. Kop: logo org (kiri), judul, logo TÜV (kanan), kotak tahun + nomor ──
  if (orgInfo?.logoUrl) {
    try {
      const { width, height } = await getImageSize(orgInfo.logoUrl);
      const scale = Math.min(p(150) / width, p(74) / height);
      doc.addImage(orgInfo.logoUrl, imageFormat(orgInfo.logoUrl), p(50), p(34), width * scale, height * scale);
    } catch (err) {
      console.warn("[generatePaymentVendorPDF] Gagal memuat logo:", err.message);
    }
  }

  doc.setFont("helvetica", "bold").setFontSize(18);
  doc.text("BUKTI PENGELUARAN BANK", p(400), p(62), { align: "center" });

  // Logo sertifikasi (TÜV Rheinland + ISPS) — sama seperti generateOrderPDF
  const tuvW = p(156);
  const tuvH = tuvW / TUV_LOGO_RATIO;
  doc.addImage(TUV_LOGO_DATA_URL, "PNG", p(598), p(27), tuvW, tuvH);

  doc.setLineWidth(1.4);
  doc.rect(p(622), p(93), p(81), p(28));
  doc.setFontSize(14);
  doc.text(yearText, p(662.5), p(113), { align: "center" });
  doc.setFontSize(11);
  doc.text(`${DOC_PREFIX}${docNo || ""}`, p(621), p(139));

  // Penanda status bila belum final (supaya cetakan draft tidak tertukar)
  if (statusCode !== "CO") {
    doc.setFont("helvetica", "bold").setFontSize(7).setTextColor(200, 0, 0);
    doc.text(`Status: ${STATUS_MAP[statusCode] || statusCode}`, p(755), p(152), { align: "right" });
    doc.setTextColor(0, 0, 0);
  }

  // ── 2. Dibayarkan kepada / Sebesar / Tanggal ────────────────────────
  doc.setLineWidth(1);
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Dibayarkan Kepada  :", p(48), p(139));
  doc.setFont("helvetica", "bold");
  fitFont(partnerName, p(509 - 199 - 6), 11);
  doc.text(partnerName, p(199), p(139));
  hLine(195, 509, 146);

  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Sebesar Rp./US$/S$ :", p(48), p(166));
  doc.setFont("helvetica", "bold").setFontSize(11);
  doc.text(`${prefix}${fmt(payAmt)}`, p(196), p(166));
  hLine(195, 509, 173);

  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Tanggal :", p(543), p(166));
  doc.text(dateLong, p(619), p(166));

  // ── 3. Tabel atas ───────────────────────────────────────────────────
  doc.setLineWidth(1.1);
  doc.rect(p(X0), p(L.tHead), p(X1 - X0), p(L.tblBottom - L.tHead));
  [CX[1], CX[2], CX[3]].forEach((x) => vLine(x, L.tHead, L.tblBottom));

  doc.setLineWidth(0.8);
  hLine(X0, X1, L.rowsTop);

  doc.setFont("helvetica", "bold").setFontSize(9.5);
  const headBase = p(L.tHead + 14.5);
  doc.text("NO.", p((CX[0] + CX[1]) / 2), headBase, { align: "center" });
  doc.text("P E N J E L A S A N", p((CX[1] + CX[2]) / 2), headBase, { align: "center" });
  doc.text("INVOICE", p((CX[2] + CX[3]) / 2), headBase, { align: "center" });
  doc.text("JUMLAH", p((CX[3] + CX[4]) / 2), headBase, { align: "center" });

  const drawAmount = (text, base) => {
    doc.text(prefix, p(CX[3] + 8), base);
    doc.text(text, p(CX[4]) - p(5), base, { align: "right" });
  };

  doc.setFont("helvetica", "normal").setFontSize(10);
  let y = L.rowsTop;
  items.forEach((it) => {
    const base = p(y) + 12.5;
    doc.setFont("helvetica", "normal").setFontSize(10);
    doc.text(it.no, p((CX[0] + CX[1]) / 2), base, { align: "center" });
    it.lines.forEach((ln, i) => doc.text(ln, p(CX[1] + 3), base + i * 11));
    if (it.invoice) {
      fitFont(it.invoice, p(CX[3] - CX[2] - 8), 10);
      doc.text(it.invoice, p((CX[2] + CX[3]) / 2), base, { align: "center" });
      doc.setFontSize(10);
    }
    drawAmount(it.amount, base);
    y += it.units * ROW_H;
    hLine(X0, X1, y);
  });
  // Baris kosong (diisi tangan bila perlu)
  for (let i = 0; i < dataRows - totalUnits; i++) {
    y += ROW_H;
    hLine(X0, X1, y);
  }

  // Baris "%" dan JUMLAH
  // if (SHOW_PCT_ROW) {
  //   doc.setFont("helvetica", "bold").setFontSize(10);
  //   doc.text(" ", p(CX[1] + 3), p(L.pctTop) + 12.5);
  // }
  hLine(X0, X1, L.sumTop);
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("JUMLAH", p(CX[2]) - p(4), p(L.sumTop) + 12.5, { align: "right" });
  drawAmount(fmt(payAmt), p(L.sumTop) + 12.5);

  // ── 4. Terbilang ────────────────────────────────────────────────────
  doc.setLineWidth(1.1);
  doc.rect(p(X0), p(L.sayTop), p(X1 - X0), p(L.sayH));
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text(sayLabel, p(48), p(L.sayTop + 14));
  doc.text(":", p(147), p(L.sayTop + 14));
  doc.setFont("helvetica", "italic");
  const sayLines = doc.splitTextToSize(String(words), p(X1 - 161 - 8)).slice(0, 2);
  doc.text(sayLines, p(161), p(L.sayTop + 14), { lineHeightFactor: 1.15 });

  // ── 5. Kotak approval (kolom TTD dikosongkan) ───────────────────────
  doc.rect(p(X0), p(L.apprTop), p(X1 - X0), p(L.apprH));
  [AX[1], AX[2], AX[3], AX[4]].forEach((x) => vLine(x, L.apprTop, L.apprBottom));

  const apprBase = p(L.apprTop + 18);
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Cheque / Bilyet Giro", p((AX[0] + AX[1]) / 2), apprBase, { align: "center" });
  APPROVAL_LABELS.forEach((label, i) => {
    doc.text(label, p((AX[i + 1] + AX[i + 2]) / 2), apprBase, { align: "center" });
  });

  // Kolom Cheque / Bilyet Giro: Bank & No (cara bayar)
  const bankBase = p(L.apprTop + 62);
  doc.setFontSize(9);
  const bankLabel = "Bank :";
  const bankX = p(48) + doc.getTextWidth(bankLabel) + 6;
  doc.text(bankLabel, p(48), bankBase);
  doc.setFontSize(8.5);
  const bankLines = doc.splitTextToSize(bankName, p(AX[1] - 6) - bankX).slice(0, 2);
  bankLines.forEach((ln, i) => doc.text(ln, bankX, bankBase + i * 9.5));
  doc.setFontSize(9);
  doc.text("No", p(48), p(L.apprTop + 93));
  doc.text(":", p(48) + 20, p(L.apprTop + 93));
  doc.setFontSize(7.5);
  doc.text(String(tenderLabel), p(48) + 30, p(L.apprTop + 93));
  // TODO approval: isi nama/QR per kolom dari histori workflow di sini (AX[i+1]..AX[i+2]).

  // ── 6. Jurnal Pembukuan (kerangka kosong, diisi manual) ─────────────
  doc.setFont("helvetica", "bold").setFontSize(14);
  doc.text("JURNAL PEMBUKUAN", p(398), p(L.jTitleY), { align: "center" });

  doc.setLineWidth(1.1);
  doc.rect(p(X0), p(L.jTop), p(X1 - X0), p(L.jBottom - L.jTop));
  JX.slice(1, -1).forEach((x) => vLine(x, L.jTop, L.jBottom));
  doc.setLineWidth(0.8);
  hLine(X0, X1, L.jRowsTop);
  for (let i = 1; i < jRows; i++) hLine(X0, X1, L.jRowsTop + i * ROW_H);

  doc.setFont("helvetica", "bold").setFontSize(9.5);
  ["No. Perkiraan", "Nama Perkiraan", "D/K", "Valas", "Rupiah"].forEach((t, i) => {
    doc.text(t, p((JX[i] + JX[i + 1]) / 2), p(L.jTop + 15), { align: "center" });
  });

  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Dibukukan Oleh,", p(161), p(L.jBottom + 11));
  doc.setFontSize(7.5);
  doc.text(FORM_CODE, p(X1), p(L.jBottom + 11), { align: "right" });

  doc.save(`Pembayaran-${docNo || documentNo}.pdf`);
}