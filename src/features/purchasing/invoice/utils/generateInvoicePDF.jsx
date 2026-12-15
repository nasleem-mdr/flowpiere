// src/features/purchasing/invoice/utils/generateInvoicePDF.jsx
// PDF Purchasing (Vendor) Invoice — layout "Jurnal Memorial / Pembelian":
// kop (logo, judul, TUV + QR verifikasi, tahun, nomor, tanggal), kotak Keterangan
// (vendor, deskripsi, terbilang, jumlah) lalu SATU tabel "Jurnal Pembelian" berisi tiga
// kelompok jurnal yang saling terkait, berurutan sesuai alur dokumen:
//   1. Jurnal Penerimaan Barang — Fact_Acct milik M_InOut (AD_Table_ID 319) dari baris penerimaan
//                                 yang di-match (M_MatchInv.M_InOutLine_ID → M_InOutLine.M_InOut_ID)
//   2. Jurnal Pembelian         — Fact_Acct milik invoice (C_Invoice, AD_Table_ID 318)
//   3. Jurnal Matching          — Fact_Acct milik M_MatchInv (AD_Table_ID 472) yang menunjuk
//                                 ke baris invoice ini (M_MatchInv.C_InvoiceLine_ID)
// Konsepnya sama dengan generateOrderPDF: jsPDF dirakit langsung di sini, TIDAK lagi
// memakai renderDocumentPDF (itu tetap dipakai dokumen lain).
//
// Isi jurnal diambil dari Fact_Acct, jadi baru terisi setelah dokumennya diposting. Kalau
// belum ada, tabelnya dicetak dengan catatan merah — bukan diisi tebakan. Bagian 2 & 3
// hanya dicetak bila invoice punya matched receipt (invoice jasa/non-stok: tidak ada).
import jsPDF from "jspdf";
import QRCode from "qrcode";
import autoTable from "jspdf-autotable";
import { idempiereApi, fkId } from "@/api/idempiereApi";
import { amountInWords, AMOUNT_LABEL } from "@/utils";
import { drawStatusWatermark } from "@/utils/pdf/drawDraftWatermark";
import { TUV_LOGO_DATA_URL, TUV_LOGO_RATIO } from "@/utils/pdf/tuvLogo";

// Cek: GET /models/ad_table?$select=AD_Table_ID&$filter=TableName eq '<nama tabel>'
const C_INVOICE_AD_TABLE_ID = 318; // C_Invoice
const M_MATCHINV_AD_TABLE_ID = 472; // M_MatchInv
const M_INOUT_AD_TABLE_ID = 319; // M_InOut

// REST iDempiere memotong hasil di ±100 baris bila tanpa $top; ID juga dipecah per ID_CHUNK
// supaya URL $filter tidak kepanjangan.
const REST_TOP = 1000;
const ID_CHUNK = 40;
const VERIFY_BASE_URL = "https://192.168.0.126:8432/view/invoice";

// Teks tetap pada kop. Nomor dicetak "<JOURNAL_PREFIX> <DocumentNo invoice>".
const JOURNAL_TITLE = "JURNAL MEMORIAL";
const JOURNAL_SUBTITLE = "PEMBELIAN";
const JOURNAL_TABLE_TITLE = "JURNAL PEMBELIAN";
const JOURNAL_PREFIX = "JP";
const GROUP_RECEIPT = "Jurnal Penerimaan Barang :";
const GROUP_INVOICE = "Jurnal Pembelian :";
const GROUP_MATCH = "Jurnal Matching :";

const STATUS_MAP = {
  DR: "Draft",
  IP: "Dalam Proses Approval",
  CO: "Selesai / Disetujui",
  CL: "Ditutup",
  VO: "Dibatalkan",
  NA: "Ditolak",
};

const MARGIN = 36;
const BLUE = [0, 0, 220];
const RED = [210, 0, 0];
const HEAD_FILL = [91, 155, 213]; // kepala tabel jurnal
const GROUP_FILL = [189, 215, 238]; // baris judul kelompok jurnal

const ROW_H = 16; // tinggi baris kotak Keterangan
const TABLE_ROW_H = 15; // tinggi baris tabel jurnal (termasuk baris kosong)
const TOTAL_ROW_H = 16;
const MIN_KET_ROWS = 6; // minimal baris di kotak Keterangan (di luar Terbilang & Jumlah)
const SAY_H = 28;
const AMOUNT_COL_W = 120; // lebar area "Rp ... angka" di kanan kotak Keterangan
const KET_LABEL_W = 72; // lebar label "Keterangan :" / "PO :" sebelum teks

// Zona waktu tampilan tetap, supaya hasil cetak sama di semua komputer.
const DISPLAY_TZ = "Asia/Jakarta";

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

// Tanggal murni (yyyy-mm-dd) → dd-mm-yyyy tanpa lewat objek Date (tak bergeser zona waktu).
const fmtDateOnly = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d ?? ""));
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return d
    ? new Date(d).toLocaleDateString("en-GB", { timeZone: DISPLAY_TZ }).replace(/\//g, "-")
    : "";
};

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Tanggal murni → dd-Mon-yyyy (mis. 30-Oct-2026), tanpa lewat objek Date.
const fmtDateMon = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d ?? ""));
  return m ? `${m[3]}-${MONTH_ABBR[Number(m[2]) - 1]}-${m[1]}` : fmtDateOnly(d);
};

const fmtIdr = (n) => Math.round(n || 0).toLocaleString("id-ID");
const fmtFx = (n) =>
  (n || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const getImageSize = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = src;
  });

const imageFormat = (dataUrl) => (/^data:image\/jpe?g/i.test(dataUrl) ? "JPEG" : "PNG");


const chunk = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

// GET <path> dengan filter "<field> eq a or <field> eq b ..." (dipecah per ID_CHUNK).
async function fetchByIds(path, field, ids, { filter = "", select = "" } = {}) {
  const parts = await Promise.all(
    chunk(ids, ID_CHUNK).map(async (group) => {
      const idFilter = `(${group.map((id) => `${field} eq ${id}`).join(" or ")})`;
      const res = await idempiereApi(
        `${path}?$filter=${filter ? `${filter} and ` : ""}${idFilter}` +
          (select ? `&$select=${select}` : "") +
          `&$top=${REST_TOP}`
      );
      return res?.records || [];
    })
  );
  return parts.flat();
}

// Ambil baris jurnal dari Fact_Acct milik dokumen (adTableId + recordIds), digabung per
// (akun, sisi D/K). Beberapa recordIds digabung jadi satu daftar (mis. semua M_MatchInv invoice).
async function fetchJournalEntries(adTableId, recordIds) {
  const ids = [...new Set((recordIds || []).filter(Boolean))];
  if (!ids.length) return [];
  let facts = await fetchByIds("/models/fact_acct", "Record_ID", ids, {
    filter: `AD_Table_ID eq ${adTableId} and PostingType eq 'A'`,
    select: "C_AcctSchema_ID,Account_ID,AmtAcctDr,AmtAcctCr,AmtSourceDr,AmtSourceCr",
  });

  // Bila ada lebih dari satu Accounting Schema, pakai yang pertama saja (hindari jurnal ganda).
  const schemaIds = facts.map((f) => Number(fkId(f.C_AcctSchema_ID))).filter(Number.isFinite);
  if (schemaIds.length) {
    const first = Math.min(...schemaIds);
    facts = facts.filter((f) => Number(fkId(f.C_AcctSchema_ID)) === first);
  }

  const byKey = new Map();
  facts.forEach((f) => {
    const accId = fkId(f.Account_ID);
    const add = (side, amt, src) => {
      if (!amt && !src) return;
      const key = `${accId}|${side}`;
      const order = Number(f.id) || 0;
      const e = byKey.get(key) || {
        accId,
        identifier: f.Account_ID?.identifier || "",
        side,
        amt: 0,
        src: 0,
        order,
      };
      e.amt += amt;
      e.src += src;
      e.order = Math.min(e.order, order);
      byKey.set(key, e);
    };
    add("D", num(f.AmtAcctDr), num(f.AmtSourceDr));
    add("K", num(f.AmtAcctCr), num(f.AmtSourceCr));
  });

  // Debit dulu, baru Kredit; di dalam sisi yang sama urut sesuai Fact_Acct.
  const entries = [...byKey.values()].sort(
    (a, b) => (a.side === b.side ? a.order - b.order : a.side === "D" ? -1 : 1)
  );

  // No. Perkiraan (Value) & Nama Perkiraan (Name) diambil dari C_ElementValue.
  const accIds = [...new Set(entries.map((e) => e.accId).filter(Boolean))];
  const accInfo = new Map();
  await Promise.all(
    accIds.map(async (id) => {
      try {
        const ev = await idempiereApi(`/models/c_elementvalue/${id}?$select=Value,Name`);
        accInfo.set(id, { no: ev?.Value || "", name: ev?.Name || "" });
      } catch (err) {
        console.warn("[generateInvoicePDF] Gagal ambil C_ElementValue:", id, err.message);
      }
    })
  );

  return entries.map((e) => {
    let info = accInfo.get(e.accId);
    if (!info) {
      // Cadangan: identifier akun biasanya "Value_Name"
      const m = /^([^_\s]+)[_\s]+(.*)$/.exec(e.identifier);
      info = m ? { no: m[1], name: m[2] } : { no: "", name: e.identifier };
    }
    return { ...e, no: info.no, name: info.name };
  });
}


// Matched Receipt + Penerimaan yang terkait invoice ini.
// Tautannya lewat M_MatchInv (baris yang memuat C_InvoiceLine_ID DAN M_InOutLine_ID), bukan
// dengan membandingkan angka M_InOutLine_ID = C_InvoiceLine_ID: keduanya sequence berbeda.
async function fetchReceiptJournals(invoiceId) {
  const none = { hasMatch: false, matchEntries: [], receipts: [] };

  const invLines = await idempiereApi(
    `/models/c_invoiceline?$filter=C_Invoice_ID eq ${invoiceId}&$select=C_InvoiceLine_ID&$top=${REST_TOP}`
  );
  const lineIds = (invLines?.records || []).map((l) => l.id).filter(Boolean);
  if (!lineIds.length) return none;

  const matches = await fetchByIds("/models/m_matchinv", "C_InvoiceLine_ID", lineIds, {
    select: "C_InvoiceLine_ID,M_InOutLine_ID",
  });
  if (!matches.length) return none;

  const ioLineIds = [
    ...new Set(matches.map((m) => Number(fkId(m.M_InOutLine_ID))).filter(Boolean)),
  ];
  const ioLines = await fetchByIds("/models/m_inoutline", "M_InOutLine_ID", ioLineIds, {
    select: "M_InOut_ID",
  });
  const inOutIds = [...new Set(ioLines.map((l) => Number(fkId(l.M_InOut_ID))).filter(Boolean))];

  const [matchEntries, receipts] = await Promise.all([
    fetchJournalEntries(M_MATCHINV_AD_TABLE_ID, matches.map((m) => m.id)),
    Promise.all(
      inOutIds.map(async (id) => {
        const [h, entries] = await Promise.all([
          idempiereApi(`/models/m_inout/${id}?$select=DocumentNo`),
          fetchJournalEntries(M_INOUT_AD_TABLE_ID, [id]),
        ]);
        return { id, documentNo: h?.DocumentNo || String(id), entries };
      })
    ),
  ]);
  receipts.sort((a, b) => a.documentNo.localeCompare(b.documentNo));
  return { hasMatch: true, matchEntries, receipts };
}



// Membangun dokumen jsPDF (belum disimpan). Dipakai oleh generateInvoicePDF (download)
// dan getInvoicePDFBlobUrl (preview), sehingga tampilannya selalu identik.
// options: { lang: 'id' | 'en', currency: 'IDR' | 'USD' | ... } (keduanya opsional)
async function buildInvoicePDF(invoiceId, documentNo, orgInfo, options = {}) {
  const { lang = "id", currency } = options;

  // ── Data ────────────────────────────────────────────────────────────
  const header = await idempiereApi(
    `/models/c_invoice/${invoiceId}` +
      `?$select=DocumentNo,DateInvoiced,DateAcct,Description,DocStatus,AD_Org_ID,CreatedBy,C_BPartner_ID,C_Order_ID,GrandTotal,C_Currency_ID,C_Invoice_UU`
  );
  const [entries, related] = await Promise.all([
    fetchJournalEntries(C_INVOICE_AD_TABLE_ID, [invoiceId]),
    // null = gagal dimuat (dicetak sebagai catatan merah, PDF invoice tetap jadi)
    fetchReceiptJournals(invoiceId).catch((err) => {
      console.warn("[generateInvoicePDF] Gagal ambil jurnal matched receipt/penerimaan:", err.message);
      return null;
    }),
  ]);

  // Nomor PO = DocumentNo dari C_Order yang ditautkan pada invoice (C_Invoice.C_Order_ID).
  let poNo = "";
  const orderId = fkId(header.C_Order_ID);
  if (orderId) {
    try {
      const po = await idempiereApi(`/models/c_order/${orderId}?$select=DocumentNo`);
      poNo = po?.DocumentNo || "";
    } catch (err) {
      console.warn("[generateInvoicePDF] Gagal ambil nomor PO:", err.message);
    }
  }

  const statusCode = header.DocStatus?.id ?? header.DocStatus;
  const docNo = header.DocumentNo || documentNo;

  const rawCurrency = String(header.C_Currency_ID?.identifier || "").trim();
  const currencyCode =
    currency || (/^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : "IDR");
  const isForeign = currencyCode !== "IDR";
  const curLabel = isForeign ? currencyCode : "Rp";
  const fmtDoc = (n) => (isForeign ? fmtFx(n) : fmtIdr(n));

  const words = amountInWords(header.GrandTotal, {
    lang,
    currency: currencyCode,
    decimals: isForeign ? 2 : 0,
  });
  const sayLabel = lang === "en" ? `${currencyCode} Say` : AMOUNT_LABEL[lang] || AMOUNT_LABEL.id;


  // QR verifikasi dokumen (sama seperti dokumen invoice lain)
  const verifyId = header.uid ?? header.C_Invoice_UU;
  const qrDataUrl = verifyId
    ? await QRCode.toDataURL(`${VERIFY_BASE_URL}/${verifyId}`, { margin: 1, width: 200 })
    : null;

  // ── Dokumen & ukuran ────────────────────────────────────────────────
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const usableW = pageW - MARGIN * 2;
  const tableBottom = pageH - 62; // batas bawah area baris bergaris

  doc.setDrawColor(0, 0, 0).setLineWidth(0.8).setTextColor(0, 0, 0);

  // ── 1. Kop ──────────────────────────────────────────────────────────
  // Kiri: logo organisasi (atau nama organisasi bila tidak ada logo)
  const leftBlockW = 120;
  if (orgInfo?.logoUrl) {
    try {
      const { width, height } = await getImageSize(orgInfo.logoUrl);
      const scale = Math.min(115 / width, 58 / height);
      doc.addImage(orgInfo.logoUrl, imageFormat(orgInfo.logoUrl), MARGIN, 24, width * scale, height * scale);
    } catch (err) {
      console.warn("[generateInvoicePDF] Gagal memuat logo:", err.message);
    }
  } else if (orgInfo?.name) {
    doc.setFont("courier", "bold").setFontSize(10);
    doc.text(doc.splitTextToSize(orgInfo.name.toUpperCase(), leftBlockW - 10), MARGIN, 40);
  }

  // Kanan atas: logo TUV + QR verifikasi, lalu kotak tahun
  const qrSize = 52;
  const qrX = pageW - MARGIN - qrSize;
  if (qrDataUrl) doc.addImage(qrDataUrl, "PNG", qrX, 24, qrSize, qrSize);

  let tuvW = 84;
  let tuvH = tuvW / TUV_LOGO_RATIO;
  if (tuvH > 52) {
    tuvH = 52;
    tuvW = tuvH * TUV_LOGO_RATIO;
  }
  const tuvX = (qrDataUrl ? qrX - 8 : pageW - MARGIN) - tuvW;
  doc.addImage(TUV_LOGO_DATA_URL, "PNG", tuvX, 24 + (52 - tuvH) / 2, tuvW, tuvH);

  const accDate = header.DateAcct || header.DateInvoiced;
  const yearMatch = /^(\d{4})/.exec(String(accDate ?? ""));
  const yearText = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const yearW = 60;
  const yearX = pageW - MARGIN - yearW;
  doc.setLineWidth(0.8).roundedRect(yearX, 84, yearW, 20, 3, 3);
  doc.setFont("helvetica", "bold").setFontSize(12);
  doc.text(yearText, yearX + yearW / 2, 98, { align: "center" });

  // Tengah: judul & subjudul (di antara logo kiri dan kluster TUV/QR)
  const titleCx = (MARGIN + leftBlockW + (tuvX - 8)) / 2;
  doc.setFont("helvetica", "bold").setFontSize(14);
  doc.text(JOURNAL_TITLE, titleCx, 52, { align: "center" });
  doc.setFontSize(10);
  doc.text(JOURNAL_SUBTITLE, titleCx, 97, { align: "center" });

  // Nomor & tanggal (kanan)
  const labelRight = pageW - MARGIN - 96;
  const valX = labelRight + 6;
  const valMaxW = pageW - MARGIN - valX;
  doc.setFont("courier", "normal").setFontSize(8);
  doc.text("Nomor :", labelRight, 122, { align: "right" });
  doc.text("Tanggal :", labelRight, 136, { align: "right" });

  // "JP" hitam, nomor invoice merah (mengecil bila kepanjangan)
  const prefixTxt = `${JOURNAL_PREFIX} `;
  const prefixW = doc.getTextWidth(prefixTxt);
  doc.text(prefixTxt, valX, 122);
  doc.setFont("courier", "bold");
  let fs = 9;
  doc.setFontSize(fs);
  while (fs > 6 && doc.getTextWidth(docNo) > valMaxW - prefixW) {
    fs -= 0.5;
    doc.setFontSize(fs);
  }
  doc.setTextColor(...RED);
  doc.text(docNo, valX + prefixW, 122);
  doc.setTextColor(0, 0, 0);
  doc.setFont("courier", "normal").setFontSize(8);
  doc.text(fmtDateMon(accDate), valX, 136);

  // ── 2. Kotak Keterangan ─────────────────────────────────────────────
  const ketTop = 148;
  const textX = MARGIN + KET_LABEL_W;
  const descMaxW = usableW - KET_LABEL_W - 12;

  doc.setFont("courier", "normal").setFontSize(8);
  const descText = String(header.Description || "").trim();
  const descLines = descText ? doc.splitTextToSize(descText, descMaxW).slice(0, 12) : [];
  const usedRows = 2 + descLines.length;
  const bodyRows = Math.max(MIN_KET_ROWS, usedRows);
  const ketH = bodyRows * ROW_H + SAY_H + TOTAL_ROW_H;
  const rowTop = (i) => ketTop + i * ROW_H;

  doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
  doc.rect(MARGIN, ketTop, usableW, ketH);
  // garis baris tipis di area keterangan
  doc.setDrawColor(120, 120, 120).setLineWidth(0.4);
  for (let i = 1; i < bodyRows; i++) doc.line(MARGIN, rowTop(i), MARGIN + usableW, rowTop(i));
  // pemisah tegas: area keterangan | terbilang | jumlah
  const sayTop = rowTop(bodyRows);
  const totTop = sayTop + SAY_H;
  doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
  doc.line(MARGIN, sayTop, MARGIN + usableW, sayTop);
  doc.line(MARGIN, totTop, MARGIN + usableW, totTop);

  const amtLabelX = MARGIN + usableW - AMOUNT_COL_W;
  const amtRightX = MARGIN + usableW - 6;

  // Baris 1: Keterangan : <vendor>
  doc.setFont("courier", "normal").setFontSize(8);
  doc.text("Keterangan :", MARGIN + 6, rowTop(0) + 11);
  doc.setFont("courier", "bold");
  const vendor = doc.splitTextToSize(
    String(header.C_BPartner_ID?.identifier || "-"),
    usableW - KET_LABEL_W - 12
  )[0];
  doc.text(vendor, textX, rowTop(0) + 11);
  doc.setLineWidth(0.5).line(textX, rowTop(0) + 13.5, textX + doc.getTextWidth(vendor), rowTop(0) + 13.5);
  doc.setLineWidth(0.8);

  // Baris 2: PO : <nomor PO> ........ Rp <jumlah>
  // Baris 3..: Description invoice (bila ada), tepat di bawah baris PO
  doc.setFont("courier", "normal");

  const baseY = rowTop(1) + 11;
  const lineHeight = 11; // sesuaikan dengan fontSize (misal 10-11 pt)
  const poText = poNo || "-";
  const gap = 8; // jarak horizontal antara poNo dan descLines
  doc.text("PO :", MARGIN + 6, baseY);
  doc.text(poText, textX, baseY);
  const poWidth = doc.getTextWidth(poText);
  const descX = textX + poWidth + gap;

  descLines.forEach((line, i) => {
    doc.text(line, descX, baseY + i * lineHeight);
  });

  doc.text(curLabel, amtLabelX, baseY);
  doc.text(fmtDoc(header.GrandTotal), amtRightX, baseY, { align: "right" });

  // Terbilang
  doc.setFont("courier", "normal").setFontSize(8);
  const sayText = `${sayLabel} : `;
  const sayLabelW = doc.getTextWidth(sayText);
  doc.text(sayText, MARGIN + 6, sayTop + 11);
  doc.setFont("courier", "italic").setFontSize(8.5).setTextColor(...BLUE);
  doc.text(
    doc.splitTextToSize(String(words), usableW - 12 - sayLabelW).slice(0, 2),
    MARGIN + 6 + sayLabelW,
    sayTop + 11
  );
  doc.setTextColor(0, 0, 0);

  // Jumlah
  doc.setFont("courier", "bold").setFontSize(8);
  doc.text("Jumlah", MARGIN + 6, totTop + 11);
  doc.text(curLabel, amtLabelX, totTop + 11);
  doc.text(fmtDoc(header.GrandTotal), amtRightX, totTop + 11, { align: "right" });

  // ── 3. Tabel Jurnal Pembelian: satu tabel, tiga kelompok jurnal ─────
  // Urutan mengikuti alur dokumen: Penerimaan Barang → Pembelian → Matching.
  const groups = [];
  if (related === null) {
    groups.push({
      label: "Jurnal Penerimaan Barang / Matching :",
      entries: [],
      emptyNote: "Gagal dimuat — coba cetak ulang.",
    });
  } else if (related.hasMatch) {
    related.receipts.forEach((r) =>
      groups.push({
        // nomor penerimaan hanya dicetak bila ada lebih dari satu penerimaan
        label: related.receipts.length > 1 ? `${GROUP_RECEIPT} ${r.documentNo}` : GROUP_RECEIPT,
        entries: r.entries,
        emptyNote: "Belum diposting ke GL.",
      })
    );
  }
  groups.push({
    label: GROUP_INVOICE,
    entries,
    emptyNote: "Jurnal belum tersedia — dokumen belum diposting ke GL.",
  });
  if (related?.hasMatch) {
    groups.push({ label: GROUP_MATCH, entries: related.matchEntries, emptyNote: "Belum diposting ke GL." });
  }

  const body = [];
  const rowEntry = []; // sejajar dengan body: entri jurnal, atau null untuk baris judul/catatan
  groups.forEach((g) => {
    body.push([
      {
        content: g.label,
        colSpan: 5,
        styles: { font: "helvetica", fontStyle: "normal", fillColor: GROUP_FILL, halign: "left" },
      },
    ]);
    rowEntry.push(null);
    if (g.entries.length) {
      g.entries.forEach((e) => {
        body.push([e.no, e.name, e.side, "", ""]);
        rowEntry.push(e);
      });
    } else {
      body.push([{ content: g.emptyNote, colSpan: 5, styles: { fontStyle: "italic", textColor: RED } }]);
      rowEntry.push(null);
    }
  });

  const headingY = ketTop + ketH + 18;
  doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(0, 0, 0);
  doc.text(JOURNAL_TABLE_TITLE, pageW / 2, headingY, { align: "center" });
  const tableTop = headingY + 8;

  const w = { no: 80, dk: 30, valas: 90, rp: 105 };
  const namaW = usableW - (w.no + w.dk + w.valas + w.rp);
  const widths = [w.no, namaW, w.dk, w.valas, w.rp];

  autoTable(doc, {
    startY: tableTop,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: pageH - tableBottom },
    theme: "grid",
    head: [["No. Perkiraan", "Nama Perkiraan", "D/K", "Valas", "Rupiah"]],
    // Kolom Valas & Rupiah digambar manual (didDrawCell) supaya "Rp" rata kiri, angka rata kanan.
    // Body tidak pernah kosong (selalu ada baris judul kelompok): body kosong membuat
    // autoTable mengabaikan columnStyles sehingga kolom kepala jadi sama lebar.
    body,
    styles: {
      font: "courier",
      fontSize: 8,
      cellPadding: { top: 3, bottom: 2.5, left: 4, right: 4 },
      minCellHeight: TABLE_ROW_H,
      valign: "middle",
      textColor: 0,
      lineColor: [0, 0, 0],
      lineWidth: 0.6,
      overflow: "linebreak",
    },
    headStyles: {
      font: "helvetica",
      fontStyle: "bold",
      textColor: 0,
      fillColor: HEAD_FILL,
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: widths[0], halign: "center" },
      1: { cellWidth: widths[1] },
      2: { cellWidth: widths[2], halign: "center" },
      3: { cellWidth: widths[3] },
      4: { cellWidth: widths[4] },
    },
    didDrawCell: (data) => {
      if (data.section !== "body") return;
      const e = rowEntry[data.row.index];
      if (!e) return;
      const { x, y, width, height } = data.cell;
      doc.setFont("courier", "normal").setFontSize(8).setTextColor(0, 0, 0);
      if (data.column.index === 4) {
        doc.text("Rp", x + 4, y + height / 2, { baseline: "middle" });
        doc.text(fmtIdr(e.amt), x + width - 4, y + height / 2, { align: "right", baseline: "middle" });
      } else if (data.column.index === 3 && isForeign) {
        doc.text(currencyCode, x + 4, y + height / 2, { baseline: "middle" });
        doc.text(fmtFx(e.src), x + width - 4, y + height / 2, { align: "right", baseline: "middle" });
      }
    },
  });

  // ── 4. Baris kosong bergaris sampai bawah + baris D/K ───────────────
  const yStart = doc.lastAutoTable.finalY;
  const rowsLeft = Math.max(0, Math.floor((tableBottom - yStart) / TABLE_ROW_H));
  const fillBottom = yStart + rowsLeft * TABLE_ROW_H;

  doc.setDrawColor(0, 0, 0).setLineWidth(0.6);
  const colXs = [];
  widths.reduce((x, cw) => {
    colXs.push(x);
    return x + cw;
  }, MARGIN);
  const innerXs = colXs.slice(1);

  if (rowsLeft > 0) {
    for (let i = 1; i <= rowsLeft; i++) {
      const yy = yStart + i * TABLE_ROW_H;
      doc.line(MARGIN, yy, MARGIN + usableW, yy);
    }
    [MARGIN, ...innerXs, MARGIN + usableW].forEach((x) => doc.line(x, yStart, x, fillBottom));
  }

  // Baris penutup: penanda D=K. Tiap kelompok harus seimbang sendiri-sendiri.
  const sumSide = (g, side) => g.entries.filter((e) => e.side === side).reduce((t, e) => t + e.amt, 0);
  const posted = groups.filter((g) => g.entries.length);
  const unbalanced = posted.filter((g) => Math.abs(sumSide(g, "D") - sumSide(g, "K")) >= 0.5);

  const totY = fillBottom;
  doc.setDrawColor(0, 0, 0).setLineWidth(0.6);
  doc.rect(MARGIN, totY, usableW, TOTAL_ROW_H);
  innerXs.forEach((x) => doc.line(x, totY, x, totY + TOTAL_ROW_H));
  if (posted.length) {
    const midY = totY + TOTAL_ROW_H / 2;
    doc.setFont("courier", "bold").setFontSize(7);
    if (unbalanced.length) doc.setTextColor(...RED);
    doc.text(unbalanced.length ? "D<>K" : "D=K", colXs[2] + widths[2] / 2, midY, {
      align: "center",
      baseline: "middle",
    });
    if (unbalanced.length) {
      doc.text(
        `Debit <> Kredit pada: ${unbalanced.map((g) => g.label.replace(/\s*:.*$/, "")).join(", ")}`,
        MARGIN + usableW,
        totY + TOTAL_ROW_H + 10,
        { align: "right" }
      );
    }
    doc.setTextColor(0, 0, 0);
  }

  // ── 5. Footer & nomor halaman (semua halaman) ───────────────────────
  const creator = header.CreatedBy?.identifier || "";
  const printedAt = new Date()
    .toLocaleDateString("en-GB", { timeZone: DISPLAY_TZ })
    .replace(/\//g, "-");
  const pageCount = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont("courier", "normal").setFontSize(7).setTextColor(0, 0, 0);
    doc.text(`Dibukukan oleh : ${creator}`, MARGIN, pageH - 34);
    doc.text(`Dicetak : ${printedAt}`, pageW - MARGIN, pageH - 34, { align: "right" });
    if (statusCode !== "CO") {
      doc.setFont("courier", "bold").setTextColor(...RED);
      doc.text(`Status: ${STATUS_MAP[statusCode] || statusCode}`, MARGIN, pageH - 24);
      doc.setTextColor(0, 0, 0);
    }
    if (pageCount > 1) {
      doc.setFont("courier", "normal").setFontSize(7);
      doc.text(`Hal ${p}/${pageCount}`, pageW - MARGIN, pageH - 16, { align: "right" });
    }
  }

  // ── 6. Watermark bila dokumen belum complete ────────────────────────
  drawStatusWatermark(doc, statusCode);
  return { doc, fileName: `PI-${docNo}.pdf` };
}

// Download PDF Purchasing Invoice.
export async function generateInvoicePDF(invoiceId, documentNo, orgInfo, options = {}) {
  const { doc, fileName } = await buildInvoicePDF(invoiceId, documentNo, orgInfo, options);
  doc.save(fileName);
}

// Preview PDF: mengembalikan { url, fileName } (blob URL).
// Pemanggil WAJIB memanggil URL.revokeObjectURL(url) setelah selesai.
export async function getInvoicePDFBlobUrl(invoiceId, documentNo, orgInfo, options = {}) {
  const { doc, fileName } = await buildInvoicePDF(invoiceId, documentNo, orgInfo, options);
  const url = URL.createObjectURL(doc.output("blob"));
  return { url, fileName };
}