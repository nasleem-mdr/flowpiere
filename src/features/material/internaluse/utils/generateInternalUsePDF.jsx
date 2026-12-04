// src/features/material/internaluse/utils/generateInternalUsePDF.jsx
// PDF Formulir Pengambilan Barang di Gudang (Internal Use) — format sama dengan
// generateGoodsReceiptPDF / generateRequisitionPDF: logo kiri, judul tengah, logo TÜV kanan,
// kotak info, tabel bergaris penuh (melebar penuh bila itemnya banyak), lalu 2 kotak
// tanda tangan berisi QR Code (nama + tanggal):
//   • Dibuat     ← pembuat dokumen (CreatedBy)
//   • Disetujui  ← node workflow "Approve Admin Gudang"
// Tidak lagi memakai renderDocumentPDF (tetap dipakai dokumen lain).
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import { idempiereApi } from "@/api/idempiereApi";
import { cleanIdentifier } from "@/utils/pdf/formatIdentifier";
import { TUV_LOGO_DATA_URL, TUV_LOGO_RATIO } from "@/utils/pdf/tuvLogo";

const M_INVENTORY_AD_TABLE_ID = 321;

const STATUS_MAP = {
  DR: "Draft",
  IP: "Dalam Proses Approval",
  CO: "Selesai / Disetujui",
  CL: "Ditutup",
  VO: "Dibatalkan",
  NA: "Ditolak",
};

// Teks tetap di pojok bawah form. Kosongkan bila form ini tidak punya kode / catatan distribusi.
const FORM_CODE = ""; // contoh: "FORM : 003 - GUD - REV : A"
const COPY_NOTES = []; // contoh: ["Original : Accounting", "Copy 1 : Gudang"]

// Susunan kotak tanda tangan (berurutan dari kiri). Sumber orang:
//   source: "creator" → pembuat dokumen (CreatedBy)
//   nodes : [...]     → nama node workflow (persis seperti di iDempiere, tak peka huruf
//                       besar/kecil); bila lebih dari satu, dipakai node terbaru yang selesai.
const SIGN_BOXES = [
  { label: "Dibuat", source: "creator" },
  { label: "Disetujui", nodes: ["Approve Admin Gudang"] },
];
// WFState node yang BELUM selesai (OR = belum mulai, OS = berjalan, OP = ditangguhkan)
const UNFINISHED_STATES = ["OR", "OS", "OP"];

const MARGIN = 36;
// Tinggi MINIMUM kotak tabel (tampilan form kertas) bila itemnya sedikit.
// Bila itemnya banyak, kotak tabel melebar sampai bawah halaman, lalu lanjut ke halaman berikutnya.
const TABLE_BODY_H = 300;

// Kotak tanda tangan + catatan distribusi
const SIG_HEAD_H = 20;
const SIG_BODY_H = 94;
const SIG_GAP = 14; // jarak kotak tabel → kotak tanda tangan
const NOTES_BLOCK_H = COPY_NOTES.length ? 12 + (COPY_NOTES.length - 1) * 9 + 6 : 0;
const SIGN_BLOCK_H = SIG_HEAD_H + SIG_BODY_H + NOTES_BLOCK_H;
const PAGE_FOOTER_H = 24; // ruang nomor halaman di dasar halaman

const qtyFmt = new Intl.NumberFormat("en-US");

// Zona waktu tampilan tetap (bukan zona waktu komputer pembuka), supaya hasil
// cetak sama di semua komputer.
const DISPLAY_TZ = "Asia/Jakarta";
// Untuk TIMESTAMP (Created, Updated): dd/mm/yyyy menurut DISPLAY_TZ.
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { timeZone: DISPLAY_TZ }) : "";
// Untuk kolom tanggal murni (MovementDate): ambil yyyy-mm-dd langsung dari string.
const fmtDateOnly = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d ?? ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : fmtDate(d);
};

const getImageSize = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = src;
  });

const imageFormat = (dataUrl) => (/^data:image\/jpe?g/i.test(dataUrl) ? "JPEG" : "PNG");

// Membangun dokumen jsPDF (belum disimpan). Dipakai oleh generateInternalUsePDF
// (download) dan getInternalUsePDFBlobUrl (preview), jadi tampilannya identik.
async function buildInternalUsePDF(internaluseId, documentNo, orgInfo) {
  // ── Data ────────────────────────────────────────────────────────────
  const header = await idempiereApi(
    `/models/m_inventory/${internaluseId}` +
      `?$select=DocumentNo,MovementDate,Created,Description,DocStatus,AD_Org_ID,CreatedBy,M_Warehouse_ID,M_Inventory_UU`
  );

  const linesRes = await idempiereApi(
    `/models/m_inventoryline` +
      `?$filter=M_Inventory_ID eq ${internaluseId}` +
      `&$select=Line,M_Product_ID,QtyInternalUse,Description` +
      `&$orderby=Line`
  );
  const lines = linesRes.records || [];

  const historyRes = await idempiereApi(
    `/models/ad_wf_eventaudit` +
      `?$filter=AD_Table_ID eq ${M_INVENTORY_AD_TABLE_ID} and Record_ID eq ${internaluseId}` +
      `&$select=AD_WF_Node_ID,AD_User_ID,UpdatedBy,Updated,WFState` +
      `&$orderby=Updated asc`
  );

  const docNo = header.DocumentNo || documentNo;
  const statusCode = header.DocStatus?.id ?? header.DocStatus;

  // Siapa yang menyelesaikan sebuah node = UpdatedBy pada record event audit.
  // AD_User_ID tidak dipakai: kosong untuk node Responsible Role, dan untuk node Invoker
  // berisi pembuat dokumen — bukan orang yang menekan Approve.
  const finishedNodes = (historyRes.records || []).filter((h) => {
    const state = h.WFState?.id ?? h.WFState;
    return !UNFINISHED_STATES.includes(state);
  });
  const latestByNode = (names = []) => {
    const wanted = names.map((n) => n.toLowerCase());
    const hits = finishedNodes.filter((h) =>
      wanted.includes((h.AD_WF_Node_ID?.identifier || "").toLowerCase())
    );
    const h = hits[hits.length - 1];
    const name = h && (h.UpdatedBy?.identifier || h.AD_User_ID?.identifier);
    return name ? { name, date: h.Updated } : null;
  };

  // Isi kotak tanda tangan. Orang yang node-nya belum selesai dibiarkan kosong.
  const creatorName = header.CreatedBy?.identifier;
  const resolvePerson = (b) =>
    b.source === "creator"
      ? creatorName
        ? { name: creatorName, date: header.Created || header.MovementDate }
        : null
      : latestByNode(b.nodes);

  const signBoxes = SIGN_BOXES.map((b) => ({ label: b.label, data: resolvePerson(b), qr: null }));

  // Satu QR per kotak: nama + tanggal approval (+ nomor dokumen)
  await Promise.all(
    signBoxes.map(async (b) => {
      if (!b.data) return;
      b.qr = await QRCode.toDataURL(
        `Nama: ${b.data.name}\nTanggal: ${fmtDate(b.data.date)}\nDokumen: ${docNo}`,
        { margin: 1, width: 200 }
      );
    })
  );

  // ── Dokumen ─────────────────────────────────────────────────────────
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const usableW = pageW - MARGIN * 2;

  doc.setDrawColor(0, 0, 0).setLineWidth(0.8).setTextColor(0, 0, 0);

  // Kecilkan font sampai muat; bila tetap tidak muat, potong dengan "..."
  const fitText = (text, maxW, size, minSize = 6.5) => {
    let s = size;
    doc.setFontSize(s);
    while (doc.getTextWidth(text) > maxW && s > minSize) {
      s -= 0.5;
      doc.setFontSize(s);
    }
    if (doc.getTextWidth(text) <= maxW) return text;
    let t = text;
    while (t.length > 1 && doc.getTextWidth(`${t}...`) > maxW) t = t.slice(0, -1);
    return `${t}...`;
  };

  // ── 1. Kop: logo kiri, judul tengah, logo TÜV kanan ─────────────────
  if (orgInfo?.logoUrl) {
    try {
      const { width, height } = await getImageSize(orgInfo.logoUrl);
      const scale = Math.min(105 / width, 52 / height);
      doc.addImage(orgInfo.logoUrl, imageFormat(orgInfo.logoUrl), MARGIN, 22, width * scale, height * scale);
    } catch (err) {
      console.warn("[generateInternalUsePDF] Gagal memuat logo:", err.message);
    }
  } else if (orgInfo?.name) {
    doc.setFont("times", "bold").setFontSize(11);
    doc.text(String(orgInfo.name).toUpperCase(), MARGIN, 40);
  }

  // Judul lebih panjang dari form lain → font 12pt supaya tidak menempel ke logo kanan.
  doc.setFont("times", "bold").setFontSize(12);
  doc.text("FORMULIR PENGAMBILAN BARANG DI GUDANG", pageW / 2, 52, { align: "center" });

  // Logo sertifikasi (TÜV + ISPS) rasio ±3:1 — lebar 104pt supaya tetap terbaca.
  const tuvW = 104;
  doc.addImage(TUV_LOGO_DATA_URL, "PNG", pageW - MARGIN - tuvW, 22, tuvW, tuvW / TUV_LOGO_RATIO);

  // Penanda status bila belum final (supaya cetakan draft tidak tertukar)
  if (statusCode !== "CO") {
    doc.setFont("helvetica", "bold").setFontSize(7).setTextColor(200, 0, 0);
    doc.text(`Status: ${STATUS_MAP[statusCode] || statusCode}`, pageW - MARGIN, 74, { align: "right" });
    doc.setTextColor(0, 0, 0);
  }

  // ── 2. Kotak info kiri (No. Dokumen, Tanggal, Gudang, Pemohon) & kotak Keterangan kanan ──
  const boxY = 82;
  const rowH = 18;
  const leftW = 255;
  const rightX = MARGIN + leftW + 10;
  const rightW = usableW - leftW - 10;

  doc.rect(MARGIN, boxY, leftW, rowH * 4);
  for (let i = 1; i < 4; i++) doc.line(MARGIN, boxY + rowH * i, MARGIN + leftW, boxY + rowH * i);

  const infoRows = [
    ["No. Dokumen", docNo],
    ["Tanggal", fmtDateOnly(header.MovementDate)],
    ["Gudang", header.M_Warehouse_ID?.identifier || ""],
    ["Pemohon", creatorName || ""],
  ];
  infoRows.forEach(([label, val], i) => {
    const ty = boxY + rowH * i + 12.5;
    doc.setFont("times", "bold").setFontSize(9.5);
    doc.text(label, MARGIN + 6, ty);
    doc.text(":", MARGIN + 92, ty);
    if (val) {
      doc.setFont("helvetica", "normal");
      const txt = fitText(String(val), leftW - 100 - 6, 8);
      doc.text(txt, MARGIN + 100, ty);
    }
  });

  doc.rect(rightX, boxY, rightW, rowH * 4);
  doc.setFont("times", "bold").setFontSize(9.5);
  doc.text("Keterangan :", rightX + 6, boxY + 12.5);
  if (header.Description) {
    doc.setFont("helvetica", "normal").setFontSize(8);
    let descLines = doc.splitTextToSize(String(header.Description), rightW - 12);
    if (descLines.length > 5) {
      descLines = descLines.slice(0, 5);
      descLines[4] = `${descLines[4].slice(0, -3)}...`;
    }
    doc.text(descLines, rightX + 6, boxY + 26, { lineHeightFactor: 1.2 });
  }

  // ── 3. Tabel item (kolom penuh sampai bawah kotak) ──────────────────
  const tableTop = boxY + rowH * 4 + 10;
  const tableBottom = tableTop + TABLE_BODY_H; // dasar kotak tabel minimum
  const fullBottom = pageH - MARGIN; // dasar kotak tabel untuk halaman penuh
  const fixed = [24, 250, 70];
  const widths = [...fixed, usableW - fixed.reduce((a, b) => a + b, 0)];

  autoTable(doc, {
    startY: tableTop,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: pageH - fullBottom },
    theme: "plain",
    head: [["No", "Nama Barang", "Qty", "Keterangan"]],
    body: lines.map((l, idx) => [
      idx + 1,
      cleanIdentifier(l.M_Product_ID?.identifier) || "-",
      qtyFmt.format(l.QtyInternalUse ?? 0),
      l.Description || "",
    ]),
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
      textColor: 0,
      lineWidth: 0,
      overflow: "linebreak",
    },
    headStyles: {
      font: "times",
      fontStyle: "bold",
      fontSize: 10,
      textColor: 0,
      cellPadding: { top: 6, bottom: 6, left: 4, right: 4 },
    },
    columnStyles: {
      0: { cellWidth: widths[0], halign: "center" },
      1: { cellWidth: widths[1] },
      2: { cellWidth: widths[2], halign: "center" },
      3: { cellWidth: widths[3] },
    },
    didParseCell: (data) => {
      if (data.section === "head") data.cell.styles.halign = "center";
    },
  });

  // ── 3b. Kotak tabel per halaman ─────────────────────────────────────
  // Digambar SETELAH tabel selesai supaya tinggi tiap halaman bisa menyesuaikan:
  //  - halaman yang bukan terakhir  → kotak penuh sampai dasar halaman;
  //  - halaman terakhir             → setinggi isi (minimal tinggi form kertas),
  //    lalu kotak tanda tangan di bawahnya bila MUAT;
  //  - bila tidak muat              → kotak penuh, dan tanda tangan pindah ke halaman baru.
  const headH = doc.lastAutoTable?.head?.[0]?.height ?? 22;
  const tableEndY = doc.lastAutoTable?.finalY ?? tableTop;
  const tablePages = doc.internal.getNumberOfPages();
  const lastBoxBottom = Math.max(tableBottom, tableEndY + 6);
  const signFits = lastBoxBottom + SIG_GAP + SIGN_BLOCK_H <= pageH - PAGE_FOOTER_H;

  for (let pg = 1; pg <= tablePages; pg++) {
    doc.setPage(pg);
    const top = pg === 1 ? tableTop : MARGIN;
    const bottom = pg === tablePages && signFits ? lastBoxBottom : fullBottom;
    doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
    doc.rect(MARGIN, top, usableW, bottom - top);
    let x = MARGIN;
    widths.slice(0, -1).forEach((cw) => {
      x += cw;
      doc.line(x, top, x, bottom);
    });
    doc.line(MARGIN, top + headH, MARGIN + usableW, top + headH);
  }

  // ── 4. Dua kotak tanda tangan + QR (halaman terakhir) ───────────────
  let sigTop;
  if (signFits) {
    doc.setPage(tablePages);
    sigTop = lastBoxBottom + SIG_GAP;
  } else {
    doc.addPage();
    sigTop = MARGIN;
  }
  const sigHeadH = SIG_HEAD_H;
  const sigBodyH = SIG_BODY_H;
  const colW = usableW / signBoxes.length;
  const qrSize = 56;

  signBoxes.forEach((box, i) => {
    const x = MARGIN + i * colW;
    const bodyTop = sigTop + sigHeadH;
    doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
    doc.rect(x, sigTop, colW, sigHeadH);
    doc.rect(x, bodyTop, colW, sigBodyH);

    doc.setFont("times", "bold").setFontSize(10);
    doc.text(box.label, x + colW / 2, sigTop + 13.5, { align: "center" });

    if (!box.data || !box.qr) return; // node belum selesai → kotak dikosongkan
    const cx = x + colW / 2;
    doc.addImage(box.qr, "PNG", cx - qrSize / 2, bodyTop + 5, qrSize, qrSize);

    doc.setFont("helvetica", "bold").setFontSize(7.5);
    const nameLines = doc.splitTextToSize(box.data.name, colW - 10).slice(0, 2);
    doc.text(nameLines, cx, bodyTop + 72, { align: "center", lineHeightFactor: 1.15 });

    doc.setFont("helvetica", "normal").setFontSize(7.5);
    doc.text(fmtDate(box.data.date), cx, bodyTop + 88, { align: "center" });
  });

  // ── 5. Catatan distribusi & kode form (opsional) ────────────────────
  const noteY = sigTop + sigHeadH + sigBodyH + 12;
  doc.setFont("helvetica", "normal").setFontSize(7);
  COPY_NOTES.forEach((t, i) => doc.text(t, MARGIN, noteY + i * 9));
  if (FORM_CODE) {
    doc.setFontSize(8);
    doc.text(FORM_CODE, pageW - MARGIN, noteY, { align: "right" });
  }

  // ── 6. Nomor halaman (bila lebih dari satu) ─────────────────────────
  const pageCount = doc.internal.getNumberOfPages();
  if (pageCount > 1) {
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(0, 0, 0);
      doc.text(`Hal ${p}/${pageCount}`, pageW - MARGIN, pageH - 16, { align: "right" });
    }
  }

  return { doc, fileName: `PengambilanBarang-${docNo}.pdf` };
}

// Download PDF Pengambilan Barang (Internal Use).
export async function generateInternalUsePDF(internaluseId, documentNo, orgInfo) {
  const { doc, fileName } = await buildInternalUsePDF(internaluseId, documentNo, orgInfo);
  doc.save(fileName);
}

// Preview PDF Pengambilan Barang: mengembalikan { url, fileName } (blob URL).
// Pemanggil WAJIB memanggil URL.revokeObjectURL(url) setelah selesai.
export async function getInternalUsePDFBlobUrl(internaluseId, documentNo, orgInfo) {
  const { doc, fileName } = await buildInternalUsePDF(internaluseId, documentNo, orgInfo);
  const url = URL.createObjectURL(doc.output("blob"));
  return { url, fileName };
}