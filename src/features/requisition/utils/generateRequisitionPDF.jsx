// src/utils/pdf/generateRequisitionPDF.jsx
// PDF Formulir Permintaan Barang (FPB) — layout mengikuti form kertas:
// logo kiri, judul tengah, logo TÜV kanan, kotak info (No/Tanggal/Departemen/Sub Divisi),
// tabel bergaris penuh, dan 4 kotak tanda tangan (Permohonan/Diperiksa/Diketahui/Disetujui)
// yang masing-masing berisi QR Code (nama + tanggal approval).
// Tidak lagi memakai renderDocumentPDF (tetap dipakai dokumen lain).
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import { idempiereApi } from "@/api/idempiereApi";
import { cleanIdentifier } from "@/utils/pdf/formatIdentifier";
import { TUV_LOGO_DATA_URL, TUV_LOGO_RATIO } from "@/utils/pdf/tuvLogo";
import { drawStatusWatermark } from "@/utils/pdf/drawDraftWatermark";

const M_REQUISITION_AD_TABLE_ID = 702;

const STATUS_MAP = {
  DR: "Draft",
  IP: "Dalam Proses Approval",
  CO: "Selesai / Disetujui",
  CL: "Ditutup",
  VO: "Dibatalkan",
  RE: "Ditolak",
};

// Teks tetap pada form kertas
const FORM_CODE = "FORM : 001 - U&P - REV : B";
const COPY_NOTES = ["Original : Accounting", "Copy 1 : Administration", "Copy 2 : Procurement"];

// Susunan kotak tanda tangan sesuai workflow Requisition.
// Tiap kotak berisi 1 atau lebih orang (masing-masing satu QR). Sumber orang:
//   source: "creator" → pembuat dokumen
//   nodes : [...]     → nama node workflow (persis seperti di iDempiere, tak peka huruf
//                       besar/kecil); bila lebih dari satu, dipakai node terbaru yang selesai.
// `role` hanya dicetak bila kotak berisi lebih dari satu orang.
const SIGN_BOXES = [
  {
    label: "Permohonan",
    people: [
      { role: "Pemohon", source: "creator" },
      { role: "Atasan", nodes: ["Persetujuan Kadep"] },
    ],
  },
  {
    label: "Diperiksa",
    people: [
      { role: "Kadep UP", nodes: ["Persetujuan Kadep Umum"] },
      { role: "Purchasing", nodes: ["Purchasing Review"] },
    ],
  },
  { label: "Diketahui", people: [{ nodes: ["Disetujui Kadep Keuangan"] }] },
  { label: "Disetujui", people: [{ nodes: ["Disetujui Kepala Divisi"] }] },
];
// WFState node yang BELUM selesai (OR = belum mulai, OS = berjalan, OP = ditangguhkan)
const UNFINISHED_STATES = ["OR", "OS", "OP"];

const MARGIN = 36;
// Tinggi MINIMUM kotak tabel (tampilan form kertas) bila itemnya sedikit.
// Bila itemnya banyak, kotak tabel melebar sampai bawah halaman (halaman penuh),
// lalu lanjut ke halaman berikutnya.
const TABLE_BODY_H = 300;

// Kotak tanda tangan + catatan distribusi
const SIG_HEAD_H = 20;
const SIG_BODY_H = 94;
const SIG_GAP = 14;                       // jarak kotak tabel → kotak tanda tangan
const NOTES_BLOCK_H = 12 + (COPY_NOTES.length - 1) * 9 + 6;   // catatan distribusi di bawah kotak
const SIGN_BLOCK_H = SIG_HEAD_H + SIG_BODY_H + NOTES_BLOCK_H;
const PAGE_FOOTER_H = 24;                 // ruang nomor halaman di dasar halaman

const qtyFmt = new Intl.NumberFormat("en-US");
// Zona waktu tampilan tetap (bukan zona waktu komputer pembuka), supaya hasil
// cetak sama di semua komputer.
const DISPLAY_TZ = "Asia/Jakarta";

// Untuk TIMESTAMP (Created, Updated): dd/mm/yyyy menurut DISPLAY_TZ.
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { timeZone: DISPLAY_TZ }) : "";

// Untuk kolom tanggal murni (DateDoc): ambil yyyy-mm-dd langsung dari string,
// tanpa lewat objek Date, jadi tidak bisa bergeser karena zona waktu.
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

/**
 * @param {number} requisitionId
 * @param {string} documentNo
 * @param {object} orgInfo - dari useOrgInfo().orgInfo (logoUrl, name, ...)
 */
// Membangun dokumen jsPDF (belum disimpan). Dipakai oleh generateRequisitionPDF
// (download) dan getRequisitionPDFBlobUrl (preview), jadi tampilannya identik.
async function buildRequisitionPDF(requisitionId, documentNo, orgInfo) {
  // ── Data ────────────────────────────────────────────────────────────
  const header = await idempiereApi(
    `/models/m_requisition/${requisitionId}` +
      `?$select=DocumentNo,DateDoc,Created,Description,DocStatus,AD_Org_ID,CreatedBy,M_Warehouse_ID,M_Requisition_UU,C_Department_ID`
  );

  // Nama departemen = C_Department.Name (bukan identifier FK, yang bisa saja
  // berisi gabungan Value + Name tergantung setelan kolom identifier).
  let departmentName = "";
  const departmentId = header.C_Department_ID?.id ?? header.C_Department_ID;
  if (departmentId && typeof departmentId !== "object") {
    try {
      const dep = await idempiereApi(`/models/c_department/${departmentId}?$select=Name`);
      departmentName = dep?.Name || "";
    } catch (err) {
      console.warn("[generateRequisitionPDF] Gagal ambil C_Department.Name:", err.message);
      departmentName = header.C_Department_ID?.identifier || "";
    }
  }

  const linesRes = await idempiereApi(
    `/models/m_requisitionline` +
      `?$filter=M_Requisition_ID eq ${requisitionId}` +
      `&$select=Line,M_Product_ID,Qty,QtyEntered,C_UOM_ID,Description` +
      `&$orderby=Line`
  );
  const lines = linesRes.records || [];

  const historyRes = await idempiereApi(
    `/models/ad_wf_eventaudit` +
      `?$filter=AD_Table_ID eq ${M_REQUISITION_AD_TABLE_ID} and Record_ID eq ${requisitionId}` +
      `&$select=AD_WF_Node_ID,AD_User_ID,UpdatedBy,Updated,WFState` +
      `&$orderby=Updated asc`
  );

  const docNo = header.DocumentNo || documentNo;
  const statusCode = header.DocStatus?.id ?? header.DocStatus;

  // Siapa yang menyetujui sebuah node = UpdatedBy pada record event audit.
  // AD_User_ID TIDAK dipakai: untuk node Responsible Role isinya kosong, dan untuk
  // node Invoker berisi pembuat dokumen — bukan orang yang menekan Approve.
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
  const resolvePerson = (p) =>
    p.source === "creator"
      ? creatorName
        ? { name: creatorName, date: header.Created || header.DateDoc }
        : null
      : latestByNode(p.nodes);

  const signBoxes = SIGN_BOXES.map((box) => ({
    label: box.label,
    people: box.people.map((p) => ({ role: p.role, data: resolvePerson(p), qr: null })),
  }));

  // Satu QR per orang: nama + tanggal approval (+ peran bila ada, + nomor dokumen)
  await Promise.all(
    signBoxes.flatMap((b) =>
      b.people.map(async (p) => {
        if (!p.data) return;
        const roleLine = b.people.length > 1 && p.role ? `\nPeran: ${p.role}` : "";
        p.qr = await QRCode.toDataURL(
          `Nama: ${p.data.name}\nTanggal: ${fmtDate(p.data.date)}${roleLine}\nDokumen: ${docNo}`,
          { margin: 1, width: 200 }
        );
      })
    )
  );

  // ── Dokumen ─────────────────────────────────────────────────────────
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const usableW = pageW - MARGIN * 2;

  doc.setDrawColor(0, 0, 0).setLineWidth(0.8).setTextColor(0, 0, 0);

  // ── 1. Kop: logo kiri, judul tengah, logo TÜV kanan ─────────────────
  if (orgInfo?.logoUrl) {
    try {
      const { width, height } = await getImageSize(orgInfo.logoUrl);
      const scale = Math.min(105 / width, 52 / height);
      doc.addImage(orgInfo.logoUrl, imageFormat(orgInfo.logoUrl), MARGIN, 22, width * scale, height * scale);
    } catch (err) {
      console.warn("[generateRequisitionPDF] Gagal memuat logo:", err.message);
    }
  } else if (orgInfo?.name) {
    doc.setFont("times", "bold").setFontSize(11);
    doc.text(String(orgInfo.name).toUpperCase(), MARGIN, 40);
  }

  doc.setFont("times", "bold").setFontSize(15);
  doc.text("FORMULIR PERMINTAAN BARANG/JASA", pageW / 2, 52, { align: "center" });

  // Logo sertifikasi (TÜV + ISPS) lebih lebar dari logo lama (rasio ±3:1), lebar 104pt
  // masih muat di sebelah kanan judul tanpa menabraknya.
  const tuvW = 104;
  doc.addImage(TUV_LOGO_DATA_URL, "PNG", pageW - MARGIN - tuvW, 22, tuvW, tuvW / TUV_LOGO_RATIO);

  // Penanda status bila belum final (supaya cetakan draft tidak tertukar)
  if (statusCode !== "CO") {
    doc.setFont("helvetica", "bold").setFontSize(7).setTextColor(200, 0, 0);
    doc.text(`Status: ${STATUS_MAP[statusCode] || statusCode}`, pageW - MARGIN, 74, { align: "right" });
    doc.setTextColor(0, 0, 0);
  }

  // ── 2. Kotak info kiri (4 baris) & kotak Nama Supplier kanan ────────
  const boxY = 82;
  const rowH = 18;
  const boxW = 210;
  const rightX = pageW - MARGIN - boxW;

  doc.rect(MARGIN, boxY, boxW, rowH * 4);
  for (let i = 1; i < 4; i++) doc.line(MARGIN, boxY + rowH * i, MARGIN + boxW, boxY + rowH * i);

  const infoRows = [
    ["No. Permintaan", docNo],
    ["Tanggal", fmtDateOnly(header.DateDoc)],
    ["Departemen", departmentName],
    ["Sub Divisi", ""],
  ];
  infoRows.forEach(([label, val], i) => {
    const ty = boxY + rowH * i + 12.5;
    doc.setFont("times", "bold").setFontSize(9.5);
    doc.text(label, MARGIN + 6, ty);
    doc.text(":", MARGIN + 92, ty);
    if (val) {
      // Perkecil font bila nama terlalu panjang untuk kotak (min 6pt), sisanya dipotong 1 baris.
      const maxW = boxW - 100 - 6;
      let fs = 8;
      doc.setFont("helvetica", "normal").setFontSize(fs);
      while (fs > 6 && doc.getTextWidth(String(val)) > maxW) {
        fs -= 0.5;
        doc.setFontSize(fs);
      }
      doc.text(doc.splitTextToSize(String(val), maxW)[0], MARGIN + 100, ty);
    }
  });

  doc.rect(rightX, boxY, boxW, rowH * 4);
  doc.setFont("times", "bold").setFontSize(9.5);
  doc.text("Nama Supplier :", rightX + 6, boxY + 12.5);

  // ── 3. Tabel item (kolom penuh sampai bawah kotak) ──────────────────
  const tableTop = boxY + rowH * 4 + 10;
  const tableBottom = tableTop + TABLE_BODY_H;   // dasar kotak tabel minimum
  const fullBottom = pageH - MARGIN;             // dasar kotak tabel untuk halaman penuh
  const fixed = [24, 236, 64, 68];
  const widths = [...fixed, usableW - fixed.reduce((a, b) => a + b, 0)];

  autoTable(doc, {
    startY: tableTop,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: pageH - fullBottom },
    theme: "plain",
    head: [["No", "Nama Barang", "Jumlah", "Satuan", "Keterangan"]],
    body: lines.map((l, idx) => [
      idx + 1,
      cleanIdentifier(l.M_Product_ID?.identifier) || "-",
      qtyFmt.format(l.QtyEntered ?? 0),
      l.C_UOM_ID?.identifier || "-",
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
      4: { cellWidth: widths[4] },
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

  // ── 4. Kotak tanda tangan + QR (halaman terakhir) ───────────────────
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

  signBoxes.forEach((box, i) => {
    const x = MARGIN + i * colW;
    const bodyTop = sigTop + sigHeadH;
    doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
    doc.rect(x, sigTop, colW, sigHeadH);
    doc.rect(x, bodyTop, colW, sigBodyH);

    doc.setFont("times", "bold").setFontSize(10);
    doc.text(box.label, x + colW / 2, sigTop + 13.5, { align: "center" });

    const n = box.people.length;
    const multi = n > 1;
    const cellW = colW / n;
    const qrSize = multi ? 44 : 52;

    box.people.forEach((p, j) => {
      const cx = x + cellW * j + cellW / 2;

      if (multi) {
        if (j > 0) {
          doc.setDrawColor(190, 190, 190).setLineWidth(0.4);
          doc.line(x + cellW * j, bodyTop + 6, x + cellW * j, bodyTop + sigBodyH - 6);
          doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
        }
        doc.setFont("helvetica", "bold").setFontSize(7);
        doc.text(p.role || "", cx, bodyTop + 10, { align: "center" });
      }

      if (!p.data || !p.qr) return;
      doc.addImage(p.qr, "PNG", cx - qrSize / 2, bodyTop + (multi ? 15 : 6), qrSize, qrSize);

      doc.setFont("helvetica", "bold").setFontSize(multi ? 6.5 : 7);
      const nameLines = doc.splitTextToSize(p.data.name, cellW - 6).slice(0, 2);
      doc.text(nameLines, cx, bodyTop + (multi ? 70 : 68), { align: "center", lineHeightFactor: 1.15 });

      doc.setFont("helvetica", "normal").setFontSize(multi ? 6.5 : 7);
      doc.text(fmtDate(p.data.date), cx, bodyTop + 88, { align: "center" });
    });
  });

  // ── 5. Catatan distribusi & kode form ───────────────────────────────
  const noteY = sigTop + sigHeadH + sigBodyH + 12;
  doc.setFont("helvetica", "normal").setFontSize(7);
  COPY_NOTES.forEach((t, i) => doc.text(t, MARGIN, noteY + i * 9));
  doc.setFontSize(8);
  doc.text(FORM_CODE, pageW - MARGIN, noteY, { align: "right" });

  // ── 6. Nomor halaman (bila lebih dari satu) ─────────────────────────
  const pageCount = doc.internal.getNumberOfPages();
  if (pageCount > 1) {
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(0, 0, 0);
      doc.text(`Hal ${p}/${pageCount}`, pageW - MARGIN, pageH - 16, { align: "right" });
    }
  }

  // ── 7. Watermark "DRAFT" bila dokumen belum complete ────────────────
  //if (shouldWatermarkDraft(statusCode)) drawDraftWatermark(doc);
  drawStatusWatermark(doc, statusCode);

  return { doc, fileName: `Requisition-${documentNo}.pdf` };
}

// Download PDF FPB.
export async function generateRequisitionPDF(requisitionId, documentNo, orgInfo) {
  const { doc, fileName } = await buildRequisitionPDF(requisitionId, documentNo, orgInfo);
  doc.save(fileName);
}

// Preview PDF FPB: mengembalikan { url, fileName } (blob URL).
// Pemanggil WAJIB memanggil URL.revokeObjectURL(url) setelah selesai.
export async function getRequisitionPDFBlobUrl(requisitionId, documentNo, orgInfo) {
  const { doc, fileName } = await buildRequisitionPDF(requisitionId, documentNo, orgInfo);
  const url = URL.createObjectURL(doc.output("blob"));
  return { url, fileName };
}