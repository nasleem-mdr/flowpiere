// Kolom mengikuti Dictionary.java dan MIncident di org.nsoft.hse
const list = (s) => s.split(',').map((x) => x.split('='));
export const STATUS = { RP: 'Reported', AS: 'Initial Assessment', IN: 'Investigation', AO: 'Action Open', VF: 'Verification', CL: 'Closed' };
export const NEXT = { RP: 'AS', AS: 'IN', IN: 'AO', AO: 'VF', VF: 'AO' };
export const LOADABLE = ['RP', 'AS', 'IN'];
const CLASSES = list('IJ=Injury / Illness,NM=Near Miss,PD=Property Damage,EN=Environmental,UA=Unsafe Act / Condition');
const ROLES = list('VI=Victim,WT=Witness,IV=Involved,PT=PTW Personnel');
const RESULTS = [['NR', 'Not Relevant'], ['OK', 'Applied and Effective'], ['IE', 'Applied, Not Effective'], ['NI', 'Not Applied']];

// [kolom, label, jenis, wajib, sumber pilihan]
export const HEADER = [
  ['HSE_Permit_ID', 'Permit to Work', 'ref', false, 'permits'], ['PermitExceptionReason', 'Alasan tanpa PTW', 'textarea'],
  ['EventDate', 'Waktu kejadian', 'datetime-local', true], ['Classification', 'Klasifikasi', 'select', false, 'classes'],
  ['WorkLocation', 'Lokasi kejadian', 'text', true], ['HSE_WorkReference_ID', 'Work reference', 'ref', false, 'refs'],
  ['Description', 'Uraian kejadian', 'textarea', true], ['ImmediateAction', 'Tindakan segera', 'textarea'],
  ['ActualImpact', 'Dampak aktual', 'textarea'], ['PotentialImpact', 'Dampak potensial', 'textarea'],
  ['MissingHazard', 'Uraian bahaya baru', 'textarea'],
];
export const FLAGS = [['IsRecordable', 'Recordable case'], ['IsLostTime', 'Lost time injury'], ['IsHazardMissing', 'Bahaya tidak ada di HIRA']];
export const OPTIONS = { classes: CLASSES };

// edit: bisa diubah pada baris salinan PTW; kolom lain hanya tampil
export const TABS = {
  person: { label: 'Personil', table: 'hse_incidentperson', order: 'Created', manual: true,
    cols: [['Name', 'Nama', 'text'], ['PersonRole', 'Peran', ROLES], ['PersonnelRole', 'Tugas', 'ro'], ['CompanyName', 'Perusahaan', 'ro'], ['CertificateNo', 'No. sertifikat', 'ro'], ['Note', 'Catatan', 'text']] },
  equipment: { label: 'Equipment', table: 'hse_incidentequipment', order: 'SeqNo',
    cols: [['SeqNo', 'No', 'ro'], ['Name', 'Alat', 'ro'], ['CertificateNo', 'No. sertifikat', 'ro'], ['IsCertified', 'Bersertifikat', 'ro'], ['IsInvolved', 'Terlibat', 'check'], ['Note', 'Catatan', 'text']] },
  checklist: { label: 'Checklist', table: 'hse_incidentchecklist', order: 'SeqNo',
    cols: [['SeqNo', 'No', 'ro'], ['Name', 'Item', 'ro'], ['IsMandatory', 'Wajib', 'ro'], ['IsChecked', 'Dicek', 'ro'], ['Note', 'Catatan', 'text']] },
  review: { label: 'Review HIRA', table: 'hse_incidenthirareview', order: 'SeqNo',
    cols: [['SeqNo', 'No', 'ro'], ['WorkStep', 'Langkah', 'ro'], ['Hazard', 'Bahaya', 'ro'], ['ExistingControl', 'Kontrol saat ini', 'ro'], ['ControlMeasure', 'Kontrol tambahan', 'ro'], ['ReviewResult', 'Hasil review', RESULTS], ['Note', 'Bukti / catatan', 'text']] },
  investigation: { label: 'Investigasi', table: 'hse_incidentinvestigation', order: 'Created', manual: true,
    cols: [['Chronology', 'Kronologi', 'text'], ['DirectCause', 'Penyebab langsung', 'text'], ['ContributingFactor', 'Faktor kontribusi', 'text'], ['RootCause', 'Akar masalah', 'text'], ['Method', 'Metode', 'text']] },
  weather: { label: 'Cuaca', table: 'hse_weathersnapshot', order: 'Created', readOnly: true,
    cols: [['Created', 'Diambil', 'ro'], ['LocationName', 'Lokasi', 'ro'], ['WeatherStatus', 'Status', 'ro'], ['WeatherDesc', 'Cuaca', 'ro'], ['Temperature', '°C', 'ro'], ['WindSpeed', 'Angin km/jam', 'ro'], ['WarningText', 'Peringatan', 'ro'], ['Note', 'Catatan', 'ro']] },
  history: { label: 'Riwayat Status', table: 'hse_statushistory', order: 'Created', readOnly: true,
    cols: [['Created', 'Waktu', 'ro'], ['FromStatus', 'Dari', 'ro'], ['ToStatus', 'Ke', 'ro'], ['CreatedBy', 'Oleh', 'ro'], ['StatusNote', 'Catatan', 'ro']] },
};
