// Tabel yang barisnya bisa diisi/dicentang dari halaman approval.
// Tabel lain tetap bisa dibuka (baca saja). Tambahkan entri baru bila ada kasus lain.
// Key = table-name huruf kecil.
import { TABS } from '@/features/management/hse/api/permitApi';

export const DOCUMENT_CONFIG = {
  hse_permit: {
    statusColumn: 'HSEStatus',
    sections: [
      {
        key: 'checklist', label: 'Checklist', parent: 'HSE_Permit_ID', ...TABS.checklist,
        title: 'Name', required: 'IsMandatory', done: 'IsChecked', edit: ['IsChecked', 'Note'],
      },
      {
        key: 'equipment', label: 'Equipment', parent: 'HSE_Permit_ID', ...TABS.equipment,
        title: 'Name', required: 'IsCertificateRequired', done: 'IsCertified',
        edit: ['IsCertified', 'CertificateNo', 'CertificateExpiry'],
        // Alat dari master: data sertifikat disalin server dari master saat disimpan
        lockedBy: 'HSE_Equipment_ID',
      },
    ],
  },
};
