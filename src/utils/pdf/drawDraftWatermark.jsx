// src/utils/pdf/drawDraftWatermark.js
// Watermark diagonal di tengah SETIAP halaman PDF, teksnya mengikuti status dokumen.
// Dipanggil di akhir pembuatan PDF (setelah semua halaman ada).
// CO (Completed) tidak diberi watermark.

// Status "belum complete" → watermark "DRAFT"
const UNCOMPLETED_STATUSES = ["DR", "IP", "IN", "AP", "??"];

// Status dengan watermark sendiri
const STATUS_WATERMARKS = {
  VO: "VOID",
  NA: "REJECTED",
  CL: "CLOSE",
  RE: "RESERVE",
};

/**
 * Teks watermark untuk sebuah status, atau null bila tidak perlu watermark.
 * Status kosong dianggap belum complete → "DRAFT".
 */
export const getWatermarkText = (statusCode) => {
  if (!statusCode || UNCOMPLETED_STATUSES.includes(statusCode)) return "DRAFT";
  return STATUS_WATERMARKS[statusCode] || null;
};

/**
 * Gambar watermark sesuai status dokumen (tidak melakukan apa-apa bila tidak perlu).
 * @param {import("jspdf").jsPDF} doc
 * @param {string} statusCode - kode DocStatus (DR, IP, AP, CO, ...)
 */
export function drawStatusWatermark(doc, statusCode) {
  const text = getWatermarkText(statusCode);
  if (text) drawDraftWatermark(doc, text);
}

/**
 * @param {import("jspdf").jsPDF} doc
 * @param {string} [text="DRAFT"]
 */
export function drawDraftWatermark(doc, text = "DRAFT") {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  let fontSize = Math.min(pageW, pageH) * 0.2; // ±120pt di A4
  const angle = 45;
  const rad = (angle * Math.PI) / 180;
  const hasGState = typeof doc.GState === "function";

  // Teks panjang (mis. "REJECTED") diperkecil supaya tidak keluar halaman.
  doc.setFont("helvetica", "bold").setFontSize(fontSize);
  const maxW = (Math.min(pageW, pageH) * 0.85) / Math.cos(rad);
  const rawW = doc.getTextWidth(text);
  if (rawW > maxW) fontSize *= maxW / rawW;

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