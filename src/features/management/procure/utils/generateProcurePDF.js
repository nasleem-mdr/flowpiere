// PDF Rencana Kerja dan Survey Procurement (A4 landscape), mengikuti pola generateRequisitionPDF
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAll } from '@/shared/api/recordApi';
import { cleanIdentifier } from '@/utils/pdf/formatIdentifier';
import { TUV_LOGO_DATA_URL, TUV_LOGO_RATIO } from '@/utils/pdf/tuvLogo';
import { drawStatusWatermark } from '@/utils/pdf/drawDraftWatermark';
import { PROCURE_LISTS } from '../procureForms';

const MARGIN = 32;
const DISPLAY_TZ = 'Asia/Jakarta';
const UNFINISHED_STATES = ['OR', 'OS', 'OP'];

const text = (v) => cleanIdentifier(v?.identifier) ?? v ?? '';
const yes = (v) => (v === true || v === 'Y' ? 'Ya' : '');
const num = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('id-ID'));
const date = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const stamp = (v) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: DISPLAY_TZ, dateStyle: 'short', timeStyle: 'short' }) : '');
const listName = (list, v) => PROCURE_LISTS[list].find(([k]) => k === String(fkId(v)))?.[1] ?? text(v);
const lines = (table, filter, order = `${table}_ID`) => fetchAll(table, `$filter=${filter}&$orderby=${order}`);

// Riwayat approval dari AD_WF_EventAudit. AD_Table_ID tabel custom berbeda tiap instalasi, jadi dicari dulu.
async function loadApproval(tableName, recordId, header) {
  const creator = header.CreatedBy?.identifier;
  const steps = creator ? [{ step: 'Dibuat oleh', name: creator, date: header.Created, state: '' }] : [];
  let warning = '';
  try {
    const tables = await idempiereApi(`/models/ad_table?$filter=toupper(TableName) eq '${tableName.toUpperCase()}'&$select=TableName`);
    const tableId = tables.records?.[0]?.id;
    if (!tableId) throw new Error(`Tabel ${tableName} tidak ditemukan`);
    const history = await fetchAll('ad_wf_eventaudit', `$filter=AD_Table_ID eq ${tableId} and Record_ID eq ${recordId}&$orderby=Updated asc`);
    history
      .filter((h) => !UNFINISHED_STATES.includes(fkId(h.WFState)))
      .filter((h) => !String(h.AD_WF_Node_ID?.identifier || '').startsWith('(')) // node otomatis: (Start), (DocComplete)
      .forEach((h) => steps.push({
        step: h.AD_WF_Node_ID?.identifier || '',
        // Yang menekan Approve ada di UpdatedBy, bukan AD_User_ID
        name: h.UpdatedBy?.identifier || h.AD_User_ID?.identifier || '',
        date: h.Updated,
        state: h.WFState?.identifier || fkId(h.WFState) || '',
      }));
  } catch (e) {
    warning = `Riwayat workflow tidak dapat dimuat: ${e.message}`;
  }
  await Promise.all(steps.map(async (s) => {
    s.qr = await QRCode.toDataURL(`Nama: ${s.name}\nTanggal: ${stamp(s.date)}\nLangkah: ${s.step}\nDokumen: ${header.DocumentNo}`, { margin: 1, width: 200 });
  }));
  return { steps, warning };
}

const imageSize = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

async function createSheet(title, header, orgInfo, info, { subtitle, table } = {}) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const pageW = pdf.internal.pageSize.getWidth();

  if (orgInfo?.logoUrl) {
    try {
      const { naturalWidth: w, naturalHeight: h } = await imageSize(orgInfo.logoUrl);
      const scale = Math.min(105 / w, 48 / h);
      pdf.addImage(orgInfo.logoUrl, /^data:image\/jpe?g/i.test(orgInfo.logoUrl) ? 'JPEG' : 'PNG', MARGIN, 22, w * scale, h * scale);
    } catch (e) {
      console.warn('[generateProcurePDF] Gagal memuat logo:', e.message);
    }
  } else if (orgInfo?.name) {
    pdf.setFont('helvetica', 'bold').setFontSize(10).text(orgInfo.name, MARGIN, 40);
  }
  pdf.setFont('helvetica', 'bold').setFontSize(15).text(title, pageW / 2, 50, { align: 'center' });
  if (subtitle) pdf.setFont('helvetica', 'bold').setFontSize(10).text(subtitle, pageW / 2, 66, { align: 'center' });
  pdf.addImage(TUV_LOGO_DATA_URL, 'PNG', pageW - MARGIN - 104, 22, 104, 104 / TUV_LOGO_RATIO);

  autoTable(pdf, {
    startY: subtitle ? 86 : 78,
    margin: { left: MARGIN, right: MARGIN },
    theme: 'grid',
    body: info,
    styles: { fontSize: 9, textColor: 0, lineColor: 0, lineWidth: 0.5 },
    columnStyles: { 0: { cellWidth: 120, fontStyle: 'bold' } },
    ...table,
  });
  return pdf;
}

// Header Rencana Kerja dua pasang label-nilai per baris. Garis tegak hanya di tepi tabel dan setelah label.
const WORKPLAN_HEADER = {
  columnStyles: { 0: { cellWidth: 120, fontStyle: 'bold' }, 1: { cellWidth: 316 }, 2: { cellWidth: 106, fontStyle: 'bold' } },
  didParseCell: ({ cell, column }) => {
    // Kolom 1 tanpa garis kanan dan kolom 2 tanpa garis kiri
    cell.styles.lineWidth = { top: 0.5, bottom: 0.5, left: column.index === 2 ? 0 : 0.5, right: column.index === 1 && cell.colSpan === 1 ? 0 : 0.5 };
  },
};

// Judul bagian + tabel; pindah halaman dulu kalau judulnya akan tertinggal di dasar halaman
function section(pdf, title, head, body, options = {}) {
  let y = pdf.lastAutoTable.finalY + 20;
  if (y > pdf.internal.pageSize.getHeight() - 110) { pdf.addPage(); y = MARGIN + 10; }
  pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor(0, 0, 0).text(title, MARGIN, y);
  autoTable(pdf, {
    startY: y + 6,
    margin: { left: MARGIN, right: MARGIN, bottom: 34 },
    theme: 'grid',
    head: [head],
    body: body.length ? body : [[{ content: 'Belum ada data.', colSpan: head.length, styles: { halign: 'center' } }]],
    styles: { fontSize: 8, textColor: 0, lineColor: 120, lineWidth: 0.4, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [224, 242, 254], textColor: 0, fontStyle: 'bold' },
    rowPageBreak: 'avoid',
    ...options,
  });
}

// Kotak approval berjajar dari kiri ke kanan sesuai urutan workflow; lebih dari 5 lanjut ke baris berikutnya
function drawApproval(pdf, steps) {
  const PER_ROW = 5;
  const HEAD = 24;
  const BODY = 92;
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const width = (pageW - MARGIN * 2) / PER_ROW;
  let y = pdf.lastAutoTable.finalY + 20;
  // Judul ikut pindah halaman bersama baris kotak pertama
  if (y + 8 + HEAD + BODY > pageH - 34) { pdf.addPage(); y = MARGIN + 10; }
  pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor(0, 0, 0).text('Approval Workflow', MARGIN, y);
  y += 8;
  const line = (v) => pdf.splitTextToSize(String(v), width - 8);
  steps.forEach((s, i) => {
    if (i && i % PER_ROW === 0) {
      y += HEAD + BODY + 8;
      if (y + HEAD + BODY > pageH - 34) { pdf.addPage(); y = MARGIN; }
    }
    const x = MARGIN + (i % PER_ROW) * width;
    const center = x + width / 2;
    pdf.setDrawColor(120, 120, 120).setLineWidth(0.5).setFillColor(224, 242, 254);
    pdf.rect(x, y, width, HEAD, 'FD');
    pdf.rect(x, y + HEAD, width, BODY);
    pdf.setFont('helvetica', 'bold').setFontSize(8);
    const title = line(s.step).slice(0, 2);
    pdf.text(title, center, y + (title.length > 1 ? 10 : 15), { align: 'center' });
    pdf.addImage(s.qr, 'PNG', center - 25, y + HEAD + 4, 50, 50);
    pdf.text(line(s.name).slice(0, 2), center, y + HEAD + 63, { align: 'center' });
    pdf.setFont('helvetica', 'normal').setFontSize(7);
    pdf.text([stamp(s.date), s.state].filter(Boolean).map(String), center, y + HEAD + 80, { align: 'center' });
  });
  pdf.lastAutoTable.finalY = y + HEAD + BODY;
}

function finish(pdf, header, approval, fileName) {
  if (approval.steps.length) drawApproval(pdf, approval.steps);
  if (approval.warning) {
    pdf.setFont('helvetica', 'normal').setFontSize(7).setTextColor(200, 0, 0);
    pdf.text(approval.warning, MARGIN, pdf.lastAutoTable.finalY + 10, { maxWidth: pdf.internal.pageSize.getWidth() - MARGIN * 2 });
    pdf.setTextColor(0, 0, 0);
  }
  const total = pdf.internal.getNumberOfPages();
  for (let p = 1; p <= total; p += 1) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal').setFontSize(7).setTextColor(0, 0, 0);
    pdf.text(`${header.DocumentNo} · Hal ${p}/${total}`, pdf.internal.pageSize.getWidth() - MARGIN, pdf.internal.pageSize.getHeight() - 16, { align: 'right' });
  }
  drawStatusWatermark(pdf, fkId(header.DocStatus));
  pdf.save(fileName);
}

export async function generateWorkPlanPDF(id, orgInfo) {
  const header = await idempiereApi(`/models/nsp_workplan/${id}`);
  const parent = `NSP_WorkPlan_ID eq ${id}`;
  const [scopes, resources, approval] = await Promise.all([
    lines('nsp_workplanscope', parent), lines('nsp_workplanline', parent), loadApproval('NSP_WorkPlan', id, header),
  ]);
  const pdf = await createSheet('RENCANA KERJA', header, orgInfo, [
    ['Departemen', text(header.C_Activity_ID), 'Tanggal Dokumen', date(header.DateDoc)],
    ['Tanggal Mulai', date(header.DateFrom), 'Tanggal Selesai', date(header.DateTo)],
    ['Catatan', { content: header.Description || '', colSpan: 3, styles: { minCellHeight: 62 } }],
  ], { subtitle: `No   ${header.DocumentNo}`, table: WORKPLAN_HEADER });

  section(pdf, 'Ruang Lingkup',
    ['No', 'Lingkup Pekerjaan', 'Unit / Equipment', 'Lokasi', 'Identifikasi Awal', 'Hasil Diharapkan', 'Status Hasil', 'Realisasi / Penyebab', 'Tindak Lanjut'],
    scopes.map((s, i) => [i + 1, s.NSP_ScopeName || '', text(s.A_Asset_ID), s.LocationName || '', s.NSP_Finding || '', s.NSP_Target || '',
      s.NSP_ResultStatus ? listName('nspResult', s.NSP_ResultStatus) : '', s.NSP_Realization || '', s.NSP_FollowUp || '']),
    { columnStyles: { 0: { cellWidth: 22 } } });

  const scopeName = (v) => scopes.find((s) => s.id === fkId(v))?.NSP_ScopeName ?? '';
  [['Resource', 'MT', 'Kebutuhan', 'Qty Stok'], ['Tools', 'EQ', 'Nama Alat', 'Qty Tersedia']].forEach(([title, type, name, stock]) => {
    section(pdf, title, ['No', 'Ruang Lingkup', name, 'Product', 'Qty', 'UOM', stock, 'Qty Beli', 'Perlu Survey'],
      resources.filter((r) => fkId(r.NSP_ResourceType) === type).map((r, i) => [i + 1, scopeName(r.NSP_WorkPlanScope_ID), r.Description || '',
        text(r.M_Product_ID), num(r.Qty), text(r.C_UOM_ID), num(r.QtyStock), num(r.QtyBuy), yes(r.IsNeedSurvey)]),
      { columnStyles: { 0: { cellWidth: 22 }, 4: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } } });
  });

  finish(pdf, header, approval, `RencanaKerja-${header.DocumentNo}.pdf`.replace(/\//g, '-'));
}

export async function generateSurveyPDF(id, orgInfo) {
  const header = await idempiereApi(`/models/nsp_survey/${id}`);
  const [items, approval] = await Promise.all([
    lines('nsp_surveyline', `NSP_Survey_ID eq ${id}`), loadApproval('NSP_Survey', id, header),
  ]);
  const quotes = await Promise.all(items.map((l) => lines('nsp_surveyquote', `NSP_SurveyLine_ID eq ${l.id}`)));
  const itemName = (l) => text(l.M_Product_ID) || text(l.C_Charge_ID) || text(l.RequestedText);

  const pdf = await createSheet('SURVEY PROCUREMENT', header, orgInfo, [
    ['No. Dokumen', header.DocumentNo],
    ['Tanggal Dokumen', date(header.DateDoc)],
    ['Tanggal Survey', date(header.DateSurvey)],
    ['Purchasing', text(header.AD_User_ID)],
    ['Wakil Departemen', text(header.Representative_ID)],
    ['Butuh Kendaraan', yes(header.IsNeedVehicle) || 'Tidak'],
    ['Catatan', header.Description || ''],
  ]);

  section(pdf, 'Item', ['No', 'Diminta', 'Product / Charge', 'Qty', 'UOM', 'Status'],
    items.map((l, i) => [i + 1, text(l.RequestedText), text(l.M_Product_ID) || text(l.C_Charge_ID), num(l.Qty), text(l.C_UOM_ID), text(l.LineStatus)]),
    { columnStyles: { 0: { cellWidth: 22 }, 3: { halign: 'right' } } });

  // Penawaran dikelompokkan per item; yang dipilih ditebalkan
  const body = [];
  const chosen = new Set();
  items.forEach((l, i) => {
    body.push([{ content: `${i + 1}. ${itemName(l)}  (${num(l.Qty)} ${text(l.C_UOM_ID)})`, colSpan: 6, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }]);
    if (!quotes[i].length) body.push([{ content: 'Belum ada penawaran.', colSpan: 6 }]);
    quotes[i].forEach((q) => {
      if (yes(q.IsSelected)) chosen.add(body.length);
      body.push([text(q.C_BPartner_ID), q.NSP_Brand || '', num(q.Price), num(Number(q.Price || 0) * Number(l.Qty || 0)), yes(q.IsSelected), q.SelectionReason || '']);
    });
  });
  section(pdf, 'Penawaran', ['Vendor', 'Merek', 'Harga', 'Jumlah', 'Dipilih', 'Alasan Pilihan'], body, {
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' } },
    didParseCell: (d) => { if (d.section === 'body' && chosen.has(d.row.index)) d.cell.styles.fontStyle = 'bold'; },
  });

  finish(pdf, header, approval, `Survey-${header.DocumentNo}.pdf`.replace(/\//g, '-'));
}
