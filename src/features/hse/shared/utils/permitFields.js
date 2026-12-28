import { TABS } from '../api/permitApi';

// [kolom, label, jenis, wajib, sumber pilihan, class grid]
export const HEADER = [
  ['DateDoc', 'Tanggal Dokumen', 'date', true], ['PermitType', 'Jenis Permit', 'select', true, 'types'],
  ['HSE_WorkReference_ID', 'Referensi Pekerjaan', 'select', true, 'refs'], ['C_BPartner_ID', 'Business Partner', 'select', false, 'partners'],
  ['WorkLocation', 'Lokasi Kerja', 'text', true], ['WorkSupervisor_ID', 'Pengawas Kerja', 'select', true, 'users'],
  ['StartTime', 'Mulai', 'datetime-local', true], ['EndTime', 'Selesai', 'datetime-local', true],
  ['Description', 'Uraian Pekerjaan', 'text', true, null, 'lg:col-span-2'],
  ['HSE_HIRA_ID', 'HIRA', 'select', false, 'hiras'], ['HSE_JSA_ID', 'JSA', 'select', false, 'jsas'], ['HIRAExceptionReason', 'Alasan tanpa HIRA', 'text'],
  ['SimultaneousOps', 'Kegiatan bersamaan', 'area'], ['Isolation', 'Isolasi / LOTO', 'area'],
  ['GasTest', 'Gas Test', 'area'], ['EmergencyPlan', 'Rencana Darurat', 'area'],
  ['HSEOfficer_ID', 'HSE Officer', 'select', false, 'users'],
  ['IsWorkAreaChecked', 'Check Area Pekerjaan', 'check'], ['IsApproved', 'Approved', 'check'],
  ['ClosureNote', 'Closure Note', 'text', false, null, 'lg:col-span-2'],
  ['StatusNote', 'Status Note', 'text', false, null, 'lg:col-span-2'],
];
export const LOOKUPS = ['HSE_WorkReference_ID', 'C_BPartner_ID', 'WorkSupervisor_ID', 'HSEOfficer_ID', 'Requester_ID', 'HSE_HIRA_ID', 'HSE_JSA_ID'];
export const AFTER_SUBMIT = ['IsWorkAreaChecked', 'ClosureNote'];

// Personil punya alur simpan sendiri (template), tab lain tetap dari permitApi
export const DETAIL_TABS = {
  personnel: {
    label: 'Personil', table: 'hse_permitpersonnel', open: ['DR', 'SB'],
    cols: [['SeqNo', 'No', 'number'], ['HSE_PersonnelTemplate_ID', 'Personil', 'template'], ['HSE_PersonnelDetail_ID', 'Sertifikat', 'certificate'], ['Name', 'Nama', 'text'],
      ['PersonnelRole', 'Peran', 'text'], ['CertificateNo', 'No Sertifikat', 'text'], ['CertificateExpiry', 'Berlaku sampai', 'date']],
  },
  ...TABS,
};
