// Kolom mengikuti Dictionary.java di org.nsoft.procure.survey: [kolom, label, jenis, wajib, sumber]
import { idempiereApi } from '@/api/idempiereApi';
import { fetchAll } from '@/shared/api/recordApi';

export const PROCURE_LISTS = {
  nspPriority: [['1', 'Urgent'], ['3', 'High'], ['5', 'Medium'], ['7', 'Low'], ['9', 'Minor']],
  nspResult: [['TC', 'Tercapai'], ['SB', 'Tercapai Sebagian'], ['TD', 'Tidak Tercapai']],
  nspVisit: [['PL', 'Direncanakan'], ['VS', 'Dikunjungi'], ['CN', 'Batal']],
};

const named = (r) => r.Name;
export const LOOKUPS = {
  planTypes: ['c_doctype', "DocBaseType eq 'NWP'", named],
  activities: ['c_activity', '', named],
  warehouses: ['m_warehouse', '', named],
  users: ['ad_user', '', named],
  products: ['m_product', '', (r) => `${r.Value} - ${r.Name}`],
  uoms: ['c_uom', '', named],
  charges: ['c_charge', '', named],
  assets: ['a_asset', '', named],
  vendors: ['c_bpartner', 'IsVendor eq true', named],
};

export async function loadOptions() {
  const entries = await Promise.all(Object.entries(LOOKUPS).map(async ([key, [table, filter, label]]) => {
    // Lookup yang tidak boleh dibaca role ini dibiarkan kosong, bukan menggagalkan halaman
    const rows = await fetchAll(table, `$filter=IsActive eq true${filter && ` and ${filter}`}`).catch(() => []);
    return [key, rows.map((r) => [r.id, label(r)])];
  }));
  return Object.fromEntries(entries);
}

export async function runProcess(value, table, id, params) {
  const result = await idempiereApi(`/processes/${value}`, {
    method: 'POST', body: JSON.stringify({ 'record-id': id, 'model-name': table, ...params }),
  });
  if (result?.isError) throw new Error(result.summary || 'Proses gagal');
  return result?.summary || 'Selesai';
}

// Dua tab memakai tabel yang sama, dibedakan NSP_ResourceType
const lineFields = (name, stock) => [['NSP_WorkPlanScope_ID', 'Ruang Lingkup', 'ref', false, 'scopes'], ['Description', name, 'text', true],
  ['M_Product_ID', 'Product', 'ref', false, 'products'], ['C_UOM_ID', 'UOM', 'ref', true, 'uoms'], ['Qty', 'Qty', 'number', true],
  ['QtyStock', stock, 'number'], ['QtyBuy', 'Qty Beli', 'number'], ['IsNeedSurvey', 'Perlu Survey', 'check']];

export const DOCS = {
  plan: {
    title: 'Rencana Kerja', table: 'nsp_workplan', path: '/procure/work-plan',
    fields: [['C_DocType_ID', 'Document Type', 'ref', true, 'planTypes'], ['DateDoc', 'Tanggal', 'date', true],
      ['C_Activity_ID', 'Departemen', 'ref', true, 'activities'], ['AD_User_ID', 'Pemohon', 'ref', true, 'users'],
      ['M_Warehouse_ID', 'Warehouse', 'ref', true, 'warehouses'], ['PriorityRule', 'Prioritas', 'select', true, 'nspPriority'],
      ['DateFrom', 'Periode Mulai', 'date', true], ['DateTo', 'Periode Selesai', 'date', true], ['Description', 'Catatan', 'textarea']],
    tabs: [
      { label: 'Ruang Lingkup', table: 'nsp_workplanscope', after: ['NSP_ResultStatus', 'NSP_Realization', 'NSP_FollowUp'],
        fields: [['NSP_ScopeName', 'Lingkup Pekerjaan', 'text', true], ['A_Asset_ID', 'Unit / Equipment', 'ref', false, 'assets'],
          ['LocationName', 'Lokasi', 'text'], ['NSP_Finding', 'Identifikasi Awal', 'textarea', true], ['NSP_Target', 'Hasil Diharapkan', 'textarea'],
          ['NSP_ResultStatus', 'Status Hasil', 'select', false, 'nspResult'], ['NSP_Realization', 'Realisasi / Penyebab', 'textarea'],
          ['NSP_FollowUp', 'Tindak Lanjut', 'textarea']] },
      { label: 'Material & Sparepart', table: 'nsp_workplanline', type: 'MT', picker: 'M_Product_ID', fields: lineFields('Kebutuhan', 'Qty Stok') },
      { label: 'Tools', table: 'nsp_workplanline', type: 'EQ', picker: 'M_Product_ID', fields: lineFields('Nama Alat', 'Qty Tersedia') },
    ],
  },
  survey: {
    title: 'Survey Procurement', table: 'nsp_survey', path: '/procure/survey',
    fields: [['DateDoc', 'Tanggal', 'date', true], ['DateSurvey', 'Tanggal Survey', 'date', true],
      ['AD_User_ID', 'Purchasing', 'ref', true, 'users'], ['Representative_ID', 'Wakil Departemen', 'ref', true, 'users'],
      ['IsNeedVehicle', 'Butuh Kendaraan', 'check'], ['Description', 'Catatan', 'textarea']],
    tabs: [
      { label: 'Item', table: 'nsp_surveyline', noAdd: true, confirm: true,
        info: ['RequestedText', 'NSP_ResourceType', 'LineStatus', 'IsNeedSurvey'],
        fields: [['M_Product_ID', 'Product', 'ref', false, 'products'], ['C_Charge_ID', 'Charge', 'ref', false, 'charges'],
          ['Qty', 'Qty', 'number', true], ['C_UOM_ID', 'UOM', 'ref', true, 'uoms'], ['IsNeedConfirm', 'Perlu Konfirmasi', 'check']],
        child: { label: 'Penawaran', table: 'nsp_surveyquote', parent: 'NSP_SurveyLine_ID',
          fields: [['C_BPartner_ID', 'Vendor', 'ref', true, 'vendors'], ['Price', 'Harga', 'number', true], ['NSP_Brand', 'Merek', 'text'],
            ['IsSelected', 'Dipilih', 'check'], ['SelectionReason', 'Alasan Pilihan', 'text']] } },
      { label: 'Jalur', table: 'nsp_surveyroute', always: true,
        fields: [['SeqNo', 'Urutan', 'number'], ['C_BPartner_ID', 'Vendor', 'ref', false, 'vendors'], ['LocationName', 'Nama Lokasi', 'text'],
          ['Address1', 'Alamat', 'text'], ['PlannedTime', 'Rencana Jam', 'datetime-local'], ['ActualTime', 'Realisasi Jam', 'datetime-local'],
          ['VisitStatus', 'Status', 'select', true, 'nspVisit'], ['Description', 'Catatan', 'textarea']] },
    ],
  },
};
