// src/utils/pdf/drawDraftWatermark.js
// Watermark "DRAFT" diagonal di tengah SETIAP halaman PDF untuk dokumen yang
// belum complete. Dipanggil di akhir pembuatan PDF (setelah semua halaman ada).

// Status yang dianggap "belum complete": Drafted, In Progress, Not Approved
// (ditolak), Invalid, dan status kosong/tak dikenal ("??").
// CO (Completed) tidak diberi watermark. CL/VO/RE (Closed/Voided/Reversed)
// juga tidak, karena dokumennya pernah complete — keterangannya sudah ada di
// teks "Status: ..." pada PDF.
const UNCOMPLETED_STATUSES = ["DR", "IP", "NA", "IN", "??"];

export const shouldWatermarkDraft = (statusCode) =>
  !statusCode || UNCOMPLETED_STATUSES.includes(statusCode);

/**
 * @param {import("jspdf").jsPDF} doc
 * @param {string} [text="DRAFT"]
 */
export function drawDraftWatermark(doc, text = "DRAFT") {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const fontSize = Math.min(pageW, pageH) * 0.2; // ±120pt di A4
  const angle = 45;
  const rad = (angle * Math.PI) / 180;
  const hasGState = typeof doc.GState === "function";

  const total = doc.internal.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.saveGraphicsState();

    if (hasGState) {
      doc.setGState(new doc.GState({ opacity: 0.12 }));
      doc.setTextColor(200, 0, 0);
    } else {
      // Fallback tanpa transparansi: warna sangat pucat
      doc.setTextColor(250, 225, 225);
    }

    doc.setFont("helvetica", "bold").setFontSize(fontSize);
    const w = doc.getTextWidth(text);
    const h = fontSize * 0.7; // perkiraan tinggi huruf kapital

    // Titik awal teks supaya pusat teks tepat di tengah halaman
    // (jsPDF memutar teks di sekitar titik awal, bukan titik tengah).
    const cx = pageW / 2;
    const cy = pageH / 2;
    const x = cx - (w / 2) * Math.cos(rad) + (h / 2) * Math.sin(rad);
    const y = cy + (w / 2) * Math.sin(rad) + (h / 2) * Math.cos(rad);

    doc.text(text, x, y, { angle });
    doc.restoreGraphicsState();
  }

  // Kembalikan warna teks default untuk kode setelahnya
  doc.setTextColor(0, 0, 0);
}