// src/utils/pdf/generateOrderPDF.jsx
// PDF Purchase Order — layout "Order Pembelian" (kotak-kotak, font Courier, kolom tabel
// penuh sampai bawah, terbilang, syarat pembayaran, baris tanda tangan).
// Tidak lagi memakai renderDocumentPDF (itu tetap dipakai dokumen lain, mis. Invoice).
import jsPDF from "jspdf";
import QRCode from "qrcode";
import autoTable from "jspdf-autotable";
import { idempiereApi } from "@/api/idempiereApi";
import { cleanIdentifier } from "@/utils/pdf/formatIdentifier";
import { amountInWords, AMOUNT_LABEL } from "@/utils";
//import { drawDraftWatermark, shouldWatermarkDraft } from "@/utils/pdf/drawDraftWatermark";
import { drawStatusWatermark } from "@/utils/pdf/drawDraftWatermark";
import { TUV_LOGO_DATA_URL, TUV_LOGO_RATIO } from "@/utils/pdf/tuvLogo";

const C_ORDER_AD_TABLE_ID = 259;

// Kolom tanda tangan (berurutan dari kiri). Tiap kolom berisi 1 orang + 1 QR Code
// (nama + tanggal approval). Sumber orang:
//   source: "creator" → pembuat dokumen
//   nodes : [...]     → nama node workflow (persis seperti di iDempiere, tak peka huruf
//                       besar/kecil); bila lebih dari satu, dipakai node terbaru yang selesai.
// `role` = jabatan yang dicetak di bawah nama.
const SIGN_COLUMNS = [
  { label: "Dibuat,",    role: "Purchasing",     source: "creator" },
  { label: "Diperiksa,", role: "Atasan",         nodes: ["Persetujuan Kadep"] },
  { label: "Diketahui,", role: "Kadep Keuangan", nodes: ["Persetujuan Finance"] },
  { label: "Diketahui,", role: "Kepala Divisi",  nodes: ["Persetujuan Kadiv"] },
];
// Kotak tanda tangan basah (wet sign) di kanan. Nama diambil dari Supervisor
// pada Organization Info (AD_OrgInfo.Supervisor_ID) milik org dokumen.
const WET_SIGN_LABEL = "Disetujui,";
const WET_SIGN_ROLE = "Direktur";
// WFState node yang BELUM selesai (OR = belum mulai, OS = berjalan, OP = ditangguhkan)
const UNFINISHED_STATES = ["OR", "OS", "OP"];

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

// Penanda otomatis dari usePurchaseOrderSubmit: baris berasal dari FPB dan user
// tidak mengisi catatan baris. Penanda ini tetap dicetak di baris bawah nama
// produk, sedangkan catatan user dicetak di samping nama produk ("Produk / Catatan").
const REF_FPB_RE = /^Ref\. FPB Line #\d+$/;

// Jarak atas baris Deskripsi header (C_Order.Description) yang dicetak tepat di
// bawah item produk terakhir. Antar-item jaraknya 4+4 = 8pt (cellPadding top/bottom
// baris), jadi 10 di sini membuat jarak ke deskripsi sedikit lebih lebar (4+10 = 14pt).
const HEADER_DESC_GAP_TOP = 10;

const qtyFmt = new Intl.NumberFormat("en-US");
const moneyFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Zona waktu tampilan tetap (bukan zona waktu komputer pembuka), supaya hasil
// cetak sama di semua komputer.
const DISPLAY_TZ = "Asia/Jakarta";

// Untuk TIMESTAMP: dd/mm/yyyy menurut DISPLAY_TZ.
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { timeZone: DISPLAY_TZ }) : "";

// Untuk kolom tanggal murni (DateOrdered, DatePromised): ambil yyyy-mm-dd langsung
// dari string, tanpa lewat objek Date, jadi tidak bisa bergeser karena zona waktu.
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

// Membangun dokumen jsPDF (belum disimpan). Dipakai oleh generateOrderPDF (download)
// dan getOrderPDFBlobUrl (preview), sehingga tampilannya selalu identik.
// options: { lang: 'id' | 'en', currency: 'IDR' | 'USD' | ... } (keduanya opsional)
async function buildOrderPDF(orderId, documentNo, orgInfo, options = {}) {
  const { lang = "id", currency } = options;

  // ── Data ────────────────────────────────────────────────────────────
  const header = await idempiereApi(
    `/models/c_order/${orderId}` +
      `?$select=DocumentNo,DateOrdered,DatePromised,Description,DocStatus,AD_Org_ID,CreatedBy,Created,C_BPartner_ID,M_Warehouse_ID,C_PaymentTerm_ID,GrandTotal,C_Currency_ID,C_Order_UU`
  );

  // Greeting (sapaan) vendor — C_BPartner.C_Greeting_ID — ditampilkan di depan
  // nama vendor pada kotak "Kepada". Header C_Order hanya membawa FK
  // C_BPartner_ID, jadi Name & Greeting diambil dari record C_BPartner-nya.
  // Kalau fetch gagal, tetap pakai identifier dari header (tanpa greeting).
  let vendorDisplay = header.C_BPartner_ID?.identifier || "-";
  const vendorId = header.C_BPartner_ID?.id;
  if (vendorId) {
    try {
      const bp = await idempiereApi(`/models/c_bpartner/${vendorId}?$select=Name,C_Greeting_ID`);
      const name = String(bp?.Name || "").trim() || vendorDisplay;
      const greeting = String(bp?.C_Greeting_ID?.identifier || "").trim();
      // Jangan dobel kalau nama sudah diawali sapaan yang sama (mis. "PT" + "PT Maju Jaya").
      const alreadyHas = greeting && `${name.toLowerCase()} `.startsWith(`${greeting.toLowerCase()} `);
      vendorDisplay = greeting && !alreadyHas ? `${greeting} ${name}` : name;
    } catch (err) {
      console.warn("[generateOrderPDF] gagal mengambil Greeting vendor:", err?.message || err);
    }
  }

  const linesRes = await idempiereApi(
    `/models/c_orderline` +
      `?$filter=C_Order_ID eq ${orderId}` +
      `&$select=Line,M_Product_ID,QtyOrdered,QtyEntered,C_UOM_ID,PriceEntered,PriceActual,LineNetAmt,Description` +
      `&$orderby=Line`
  );
  const lines = linesRes.records || [];

  const historyRes = await idempiereApi(
    `/models/ad_wf_eventaudit` +
      `?$filter=AD_Table_ID eq ${C_ORDER_AD_TABLE_ID} and Record_ID eq ${orderId}` +
      `&$select=AD_WF_Node_ID,AD_User_ID,UpdatedBy,Updated,WFState` +
      `&$orderby=Updated asc`
  );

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

  const statusCode = header.DocStatus?.id ?? header.DocStatus;

  const rawCurrency = String(header.C_Currency_ID?.identifier || "").trim();
  const currencyCode =
    currency || (/^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : "IDR");

  const words = amountInWords(header.GrandTotal, {
    lang,
    currency: currencyCode,
    decimals: currencyCode === "IDR" ? 0 : 2,
  });
  const sayLabel = lang === "en" ? `${currencyCode} Say` : AMOUNT_LABEL[lang] || AMOUNT_LABEL.id;

  // Isi kolom tanda tangan. Orang yang node-nya belum selesai dibiarkan kosong.
  const docNo = header.DocumentNo || documentNo;
  const creatorName = header.CreatedBy?.identifier;
  const resolvePerson = (col) =>
    col.source === "creator"
      ? creatorName
        ? { name: creatorName, date: header.Created || header.DateOrdered }
        : null
      : latestByNode(col.nodes);

  const signColumns = SIGN_COLUMNS.map((col) => ({ ...col, data: resolvePerson(col), qr: null }));

  // Satu QR per orang: nama + tanggal approval + peran + nomor dokumen
  await Promise.all(
    signColumns.map(async (c) => {
      if (!c.data) return;
      c.qr = await QRCode.toDataURL(
        `Nama: ${c.data.name}\nTanggal: ${fmtDate(c.data.date)}\nPeran: ${c.role}\nDokumen: ${docNo}`,
        { margin: 1, width: 200 }
      );
    })
  );

  // Wet sign: Supervisor pada Organization Info (AD_OrgInfo) milik org dokumen
  let supervisorName = "";
  const orgId = header.AD_Org_ID?.id ?? header.AD_Org_ID;
  if (orgId && typeof orgId !== "object") {
    try {
      const oi = await idempiereApi(
        `/models/ad_orginfo?$filter=AD_Org_ID eq ${orgId}&$select=Supervisor_ID`
      );
      supervisorName = oi?.records?.[0]?.Supervisor_ID?.identifier || "";
    } catch (err) {
      console.warn("[generateOrderPDF] Gagal ambil Supervisor org:", err.message);
    }
  }

  // ── Dokumen & ukuran ────────────────────────────────────────────────
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const usableW = pageW - MARGIN * 2;

  doc.setDrawColor(0, 0, 0).setLineWidth(0.8).setTextColor(0, 0, 0);

  // ── 1. Kop: logo kiri, nama perusahaan, kotak "ORDER PEMBELIAN" kanan ──
  const boxW = 165;
  const boxX = pageW - MARGIN - boxW;

  if (orgInfo?.logoUrl) {
    try {
      const { width, height } = await getImageSize(orgInfo.logoUrl);
      const scale = Math.min(115 / width, 58 / height);
      doc.addImage(orgInfo.logoUrl, imageFormat(orgInfo.logoUrl), MARGIN, 24, width * scale, height * scale);
    } catch (err) {
      console.warn("[generateOrderPDF] Gagal memuat logo:", err.message);
    }
  }

  const nameX = MARGIN + 150;
  const nameW = boxX - nameX - 10;
  doc.setFont("courier", "bold").setFontSize(11);
  const nameLines = doc.splitTextToSize((orgInfo?.name || "").toUpperCase(), nameW);
  doc.text(nameLines, nameX, 50);

  const addrLines = orgInfo?.addressLines?.length ? orgInfo.addressLines : orgInfo?.address ? [orgInfo.address] : [];
  if (addrLines.length) {
    doc.setFont("courier", "normal").setFontSize(7);
    let ay = 50 + nameLines.length * 12;
    addrLines.forEach((line) => {
      doc.splitTextToSize(line, nameW).forEach((l) => {
        doc.text(l, nameX, ay);
        ay += 9;
      });
    });
  }

  // Logo sertifikasi (TÜV Rheinland + ISPS) — rata kanan, tepat di atas kotak "ORDER PEMBELIAN"
  const tuvW = 100;
  const tuvH = tuvW / TUV_LOGO_RATIO;
  doc.addImage(TUV_LOGO_DATA_URL, "PNG", boxX + boxW - tuvW, 51 - tuvH, tuvW, tuvH);

  doc.rect(boxX, 56, boxW, 26);
  doc.rect(boxX, 82, boxW, 24);
  doc.setFont("helvetica", "bold").setFontSize(11);
  doc.text("ORDER PEMBELIAN", boxX + boxW / 2, 73, { align: "center" });
  doc.setFont("courier", "bold").setFontSize(8);
  const poLabel = "PO. No : ";
  doc.text(poLabel, boxX + 6, 98);
  doc.setTextColor(...BLUE);
  doc.text(String(header.DocumentNo || ""), boxX + 6 + doc.getTextWidth(poLabel), 98);
  doc.setTextColor(0, 0, 0);

  // Penanda status bila PO belum final (supaya cetakan draft tidak tertukar)
  if (statusCode !== "CO") {
    doc.setFont("courier", "bold").setFontSize(7).setTextColor(200, 0, 0);
    doc.text(`Status: ${STATUS_MAP[statusCode] || statusCode}`, boxX + boxW, 117, { align: "right" });
    doc.setTextColor(0, 0, 0);
  }

  // ── 2. Tiga kotak info: Kepada | Alamat Pengiriman | Tanggal ────────
  const infoY = 132;
  const infoH = 64;
  const gap = 10;
  const infoW = (usableW - gap * 2) / 3;
  const innerW = infoW - 16;

  const drawBox = (i, drawContent) => {
    const x = MARGIN + i * (infoW + gap);
    doc.rect(x, infoY, infoW, infoH);
    drawContent(x + 8);
  };
  const writeLines = (lines, x, y0) => {
    let y = y0;
    lines.forEach((t) => {
      doc.splitTextToSize(String(t), innerW).forEach((l) => {
        doc.text(l, x, y);
        y += 10;
      });
    });
  };

  doc.setFont("courier", "normal").setFontSize(8);
  drawBox(0, (x) => {
    doc.text("Kepada :", x, infoY + 14);
    writeLines([vendorDisplay], x, infoY + 27);
  });
  drawBox(1, (x) => {
    doc.text("Alamat Pengiriman", x, infoY + 14);
    writeLines([orgInfo?.name || "", header.M_Warehouse_ID?.identifier || ""].filter(Boolean), x, infoY + 27);
  });
  drawBox(2, (x) => {
    const lbl1 = "Tanggal : ";
    doc.text(lbl1, x, infoY + 14);
    const dx = x + doc.getTextWidth(lbl1);
    const d1 = fmtDateOnly(header.DateOrdered);
    doc.setFont("courier", "bold").setTextColor(...BLUE);
    doc.text(d1, dx, infoY + 14);
    doc.setLineWidth(0.5).line(dx, infoY + 17, dx + doc.getTextWidth(d1), infoY + 17).setLineWidth(0.8);
    doc.setFont("courier", "normal").setTextColor(0, 0, 0);

    const lbl2 = "Tanggal Pengiriman : ";
    doc.text(lbl2, x, infoY + 29);
    doc.setFont("courier", "bold").setTextColor(...BLUE);
    doc.text(fmtDateOnly(header.DatePromised), x + doc.getTextWidth(lbl2), infoY + 29);
    doc.setFont("courier", "normal").setTextColor(0, 0, 0);
  });

  // ── 3. Ruang footer (dihitung dulu supaya tabel berhenti di atasnya) ─
  const totalRowH = 16;
  const sayH = 40;
  const termsH = 18;
  const sigBoxH = 90;
  const footerH = totalRowH + 8 + sayH + 4 + termsH + 6 + sigBoxH + 28;
  const tableBottom = pageH - footerH;

  // ── 4. Tabel item: kolom bergaris penuh sampai tableBottom ───────────
  const tableTop = infoY + infoH + 14;
  const w = { no: 24, qty: 55, unit: 38, price: 75, total: 88 };
  const descW = usableW - (w.no + w.qty + w.unit + w.price + w.total);
  const widths = [w.no, descW, w.qty, w.unit, w.price, w.total];

  autoTable(doc, {
    startY: tableTop,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: footerH },
    theme: "plain",
    head: [["No", "Description", "Qty", "Unit", "Price/Unit", "Total"]],
    body: [
      ...lines.map((l, idx) => {
        const prod = cleanIdentifier(l.M_Product_ID?.identifier) || "-";
        const desc = String(l.Description || "").trim();

        // Catatan user → di samping nama produk: "Air Mineral / Aqua".
        // Penanda "Ref. FPB Line #N" tetap di baris bawah.
        let descCell = prod;
        if (desc) {
          descCell = REF_FPB_RE.test(desc) ? `${prod}\n${desc}` : `${prod} / ${desc}`;
        }

        return [
          idx + 1,
          descCell,
          qtyFmt.format(l.QtyEntered ?? 0),
          l.C_UOM_ID?.identifier || "-",
          qtyFmt.format(l.PriceEntered ?? 0),
          qtyFmt.format(l.LineNetAmt ?? 0),
        ];
      }),
      // Deskripsi header (C_Order.Description): satu baris tambahan di kolom
      // Description, selalu tepat di bawah item produk terakhir (ikut bergeser
      // sesuai jumlah item, dan pindah halaman bersama tabel bila perlu).
      // Jarak atasnya sedikit lebih lebar dari jarak antar-item.
      ...(String(header.Description || "").trim()
        ? [
            [
              "",
              {
                content: `Catatan:\n${String(header.Description).trim()}`,
                styles: {
                  fontStyle: "italic",
                  cellPadding: { top: HEADER_DESC_GAP_TOP, bottom: 4, left: 4, right: 4 },
                },
              },
              "",
              "",
              "",
              "",
            ],
          ]
        : []),
    ],
    styles: {
      font: "courier",
      fontSize: 8,
      cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
      textColor: 0,
      lineWidth: 0,
      overflow: "linebreak",
    },
    headStyles: { font: "helvetica", fontStyle: "bold", textColor: 0 },
    columnStyles: {
      0: { cellWidth: widths[0], halign: "left" },
      1: { cellWidth: widths[1] },
      2: { cellWidth: widths[2], halign: "right" },
      3: { cellWidth: widths[3] },
      4: { cellWidth: widths[4], halign: "right" },
      5: { cellWidth: widths[5], halign: "right" },
    },
    didDrawPage: (data) => {
      const top = data.pageNumber === 1 ? tableTop : MARGIN;
      const headH = data.table?.head?.[0]?.height ?? 18;
      doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
      doc.rect(MARGIN, top, usableW, tableBottom - top);
      let x = MARGIN;
      widths.slice(0, -1).forEach((cw) => {
        x += cw;
        doc.line(x, top, x, tableBottom);
      });
      doc.line(MARGIN, top + headH, MARGIN + usableW, top + headH);
    },
  });

  // ── 5. Baris TOTAL (halaman terakhir) ────────────────────────────────
  const priceX = MARGIN + widths[0] + widths[1] + widths[2] + widths[3];
  const totalX = priceX + widths[4];
  let y = tableBottom;

  doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
  doc.rect(MARGIN, y, usableW, totalRowH);
  doc.line(priceX, y, priceX, y + totalRowH);
  doc.line(totalX, y, totalX, y + totalRowH);
  doc.setFont("courier", "normal").setFontSize(8);
  doc.text(`TOTAL  ${currencyCode}`, priceX + 4, y + 11);
  doc.setFont("courier", "bold");
  doc.text(moneyFmt.format(header.GrandTotal ?? 0), MARGIN + usableW - 4, y + 11, { align: "right" });
  y += totalRowH + 8;

  // ── 6. Terbilang ─────────────────────────────────────────────────────
  doc.rect(MARGIN, y, usableW, sayH);
  doc.setFont("courier", "normal").setFontSize(8);
  const sayText = `${sayLabel} : `;
  const sayLabelW = doc.getTextWidth(sayText);
  doc.text(sayText, MARGIN + 8, y + 14);
  doc.setFont("courier", "italic").setFontSize(9).setTextColor(...BLUE);
  doc.text(doc.splitTextToSize(String(words), usableW - 16 - sayLabelW).slice(0, 3), MARGIN + 8 + sayLabelW, y + 14);
  doc.setTextColor(0, 0, 0);
  y += sayH + 4;

  // ── 7. Syarat pembayaran ─────────────────────────────────────────────
  doc.rect(MARGIN, y, usableW, termsH);
  doc.setFont("courier", "normal").setFontSize(8);
  doc.text(`Syarat Pembayaran :  ${header.C_PaymentTerm_ID?.identifier || "-"}`, MARGIN + 8, y + 12);
  y += termsH + 6;

  // ── 8. Tanda tangan: Supplier | 4 kolom QR | kotak Wet Sign ──────────
  const sigTop = y;
  const wetW = 128;
  const wetX = pageW - MARGIN - wetW;
  const supplierW = 98;
  const colsX0 = MARGIN + 108;
  const colStep = (wetX - 8 - colsX0) / signColumns.length;
  const textW = colStep - 4;
  const qrSize = 45;

  // Pas-kan 1 baris teks ke lebar tertentu: font diperkecil (min 5.5pt), sisanya dipotong.
  const fitText = (text, maxW, startSize) => {
    let fs = startSize;
    doc.setFontSize(fs);
    while (fs > 5.5 && doc.getTextWidth(text) > maxW) {
      fs -= 0.5;
      doc.setFontSize(fs);
    }
    return doc.splitTextToSize(text, maxW)[0] || "";
  };

  // Supplier (kiri)
  doc.setFont("courier", "normal").setFontSize(8);
  doc.text("Disetujui Supplier,", MARGIN, sigTop + 10);
  const vendorLines = doc.splitTextToSize(header.C_BPartner_ID?.identifier || "-", supplierW).slice(0, 2);
  doc.text(vendorLines, MARGIN, sigTop + 79);

  // Kolom Dibuat / Diperiksa / Diketahui / Diketahui
  signColumns.forEach((c, i) => {
    const x = colsX0 + i * colStep;
    doc.setFont("helvetica", "normal").setFontSize(7.5);
    doc.text(c.label, x, sigTop + 10);

    if (c.data && c.qr) {
      doc.addImage(c.qr, "PNG", x, sigTop + 16, qrSize, qrSize);
      doc.setFont("helvetica", "normal");
      doc.text(fitText(c.data.name, textW, 7), x, sigTop + 72);
    }
    doc.setFont("helvetica", "normal");
    doc.text(fitText(c.role, textW, 7), x, sigTop + 82);
  });

  // Kotak Wet Sign (kanan) — Direktur / Supervisor Organization Info
  doc.setDrawColor(0, 0, 0).setLineWidth(0.8);
  doc.rect(wetX, sigTop, wetW, sigBoxH);
  const wetCx = wetX + wetW / 2;
  doc.setFont("helvetica", "normal").setFontSize(7.5);
  doc.text(WET_SIGN_LABEL, wetCx, sigTop + 11, { align: "center" });
  if (supervisorName) {
    doc.setFont("helvetica", "normal");
    const wetName = fitText(supervisorName, wetW - 12, 7);
    doc.text(wetName, wetCx, sigTop + 70, { align: "center" });
    const nw = doc.getTextWidth(wetName);
    doc.setLineWidth(0.5).line(wetCx - nw / 2, sigTop + 72.5, wetCx + nw / 2, sigTop + 72.5).setLineWidth(0.8);
  }
  doc.setFont("helvetica", "normal").setFontSize(7);
  doc.text(WET_SIGN_ROLE, wetCx, sigTop + 82, { align: "center" });

  // ── 9. Nomor halaman (bila lebih dari satu) ──────────────────────────
  const pageCount = doc.internal.getNumberOfPages();
  if (pageCount > 1) {
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFont("courier", "normal").setFontSize(7).setTextColor(0, 0, 0);
      doc.text(`Hal ${p}/${pageCount}`, pageW - MARGIN, pageH - 16, { align: "right" });
    }
  }

  // ── 10. Watermark "DRAFT" bila dokumen belum complete ────────────────
  //if (shouldWatermarkDraft(statusCode)) drawDraftWatermark(doc);
  drawStatusWatermark(doc, statusCode);
  return { doc, fileName: `PO-${header.DocumentNo || documentNo}.pdf` };
}

// Download PDF PO.
export async function generateOrderPDF(orderId, documentNo, orgInfo, options = {}) {
  const { doc, fileName } = await buildOrderPDF(orderId, documentNo, orgInfo, options);
  doc.save(fileName);
}

// Preview PDF PO: mengembalikan { url, fileName } (blob URL).
// Pemanggil WAJIB memanggil URL.revokeObjectURL(url) setelah selesai.
export async function getOrderPDFBlobUrl(orderId, documentNo, orgInfo, options = {}) {
  const { doc, fileName } = await buildOrderPDF(orderId, documentNo, orgInfo, options);
  const url = URL.createObjectURL(doc.output("blob"));
  return { url, fileName };
}