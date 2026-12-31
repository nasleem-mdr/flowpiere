// Kolom mengikuti Dictionary.java di org.nsoft.hse
// [kolom, label, jenis, wajib, sumber pilihan, tampilJika]
const src = (...types) => (h) => types.includes(h.SourceType);
const list = (s) => s.split(',').map((x) => x.split('='));

export const LISTS = {
  sourceTypes: list('MN=Manual,IN=Internal,PO=Purchase Order,SO=Sales Order,PJ=Project,RQ=Request / Work Order'),
  statuses: list('DR=Draft,RV=Menunggu Review HSE,AP=Approved,CL=Closed'),
  observations: list('UA=Unsafe Act,UC=Unsafe Condition,PO=Positive Observation,IM=Improvement,NM=Near Miss'),
  categories: list('PP=PPE,HK=Housekeeping,EL=Electrical,WH=Work at Height,FR=Fire,MC=Machine,EV=Environment,OT=Other'),
  controls: list('EL=Elimination,SU=Substitution,EN=Engineering,AD=Administrative,PP=PPE'),
  permitTypes: list('HW=Hot Work,CW=Cold Work,WH=Work at Height,CS=Confined Space,EL=Electrical / LOTO,EX=Excavation,LF=Lifting Operation,GW=General Work'),
  jsaRisk: list('L=Low,M=Medium,H=High'),
  jsaResidual: list('M=Medium,L=Low'),
  scale: list('1=1,2=2,3=3,4=4,5=5'),
};

export const FORMS = {
  workReference: {
    title: 'Work Reference', table: 'hse_workreference', path: '/hse/work-reference',
    defaults: { SourceType: 'MN' },
    // Urutan mengikuti desain (dua kolom, baca kiri ke kanan)
    fields: [
      ['DateDoc', 'Tanggal Dokumen', 'date', true], ['SourceType', 'Rujukan/Sumber', 'select', true, 'sourceTypes'],
      ['C_Order_ID', 'Order', 'ref', true, 'orders', src('PO', 'SO')], ['C_Project_ID', 'Project', 'ref', true, 'projects', src('PJ')],
      ['R_Request_ID', 'Request', 'ref', true, 'requests', src('RQ')], ['C_BPartner_ID', 'Business Partner', 'ref', false, 'partners'],
      ['WorkLocation', 'Lokasi Kejadian', 'text'], ['HSEStatus', 'Status Dokumen', 'status'],
      ['StartDate', 'Tanggal Mulai', 'date'], ['EndDate', 'Tanggal Selesai', 'date'],
      // Untuk sumber transaksi, server mengisi uraian kosong dari dokumen asal
      ['Description', 'Uraian Pekerjaan', 'textarea', (h) => src('MN', 'IN')(h)],
      ['StatusNote', 'Catatan', 'textarea'],
    ],
  },
  seo: {
    title: 'SEO', table: 'hse_seo', path: '/hse/seo',
    defaults: { ObservationType: 'UA', Category: 'PP' },
    fields: [
      ['DateDoc', 'Tanggal Dokumen', 'date', true], ['EventDate', 'Waktu Kejadian', 'datetime-local', true],
      ['ObservationType', 'Jenis Observasi', 'select', true, 'observations'], ['Category', 'Kategori', 'select', true, 'categories'],
      ['WorkLocation', 'Lokasi Kegiatan', 'text', true], ['ObservedPerson_ID', 'Orang terkait', 'ref', false, 'users'],
      ['PIC_Role_ID', 'PIC Role', 'ref', (h) => h.ObservationType !== 'PO', 'roles'], ['DueDate', 'Batas Waktu', 'date'],
      ['Description', 'Uraian kejadian', 'textarea', true], ['ImmediateAction', 'Tindakan segera', 'textarea'],
    ],
  },
  jsa: {
    title: 'JSA', table: 'hse_jsa', path: '/hse/jsa', defaults: {},
    fields: [
      ['DateDoc', 'Tanggal dokumen', 'date', true], ['Name', 'Nama', 'text', true],
      ['PermitType', 'Jenis permit (sumber langkah kerja)', 'select', false, 'permitTypes'],
      ['HSE_WorkReference_ID', 'Work reference', 'ref', true, 'refs'], ['WorkSupervisor_ID', 'Pengawas kerja', 'ref', true, 'users'],
      ['WorkLocation', 'Lokasi kerja', 'text', true], ['Description', 'Uraian pekerjaan', 'textarea'],
      ['PPE', 'APD', 'textarea'], ['EmergencyPlan', 'Rencana darurat', 'textarea'], ['StatusNote', 'Catatan status', 'text'],
    ],
    // Level risiko dipilih langsung (tanpa Likelihood x Severity), sama dengan MJsaLine
    lines: {
      table: 'hse_jsaline', parent: 'HSE_JSA_ID',
      fields: [
        ['SeqNo', 'No', 'number', true], ['WorkStep', 'Langkah kerja', 'text', true], ['Hazard', 'Bahaya', 'text'],
        ['Consequence', 'Konsekuensi', 'text'], ['ExistingControl', 'Kontrol saat ini', 'text'],
        ['InitialRisk', 'Risiko awal', 'select', false, 'jsaRisk'],
        ['ControlMeasure', 'Kontrol tambahan', 'text'], ['ControlType', 'Hierarki kontrol', 'select', false, 'controls'],
        ['ResidualRisk', 'Risiko residual', 'select', (r) => r.InitialRisk === 'H' && !!r.ControlMeasure?.trim(), 'jsaResidual'],
        ['PIC_ID', 'PIC', 'ref', false, 'users'], ['DueDate', 'Batas waktu', 'date'],
        ['IsMandatory', 'Wajib di checklist PTW', 'check'],
      ],
    },
  },
  hira: {
    title: 'HIRA', table: 'hse_hira', path: '/hse/hira', defaults: {},
    fields: [
      ['DateDoc', 'Tanggal dokumen', 'date', true], ['Name', 'Nama', 'text', true],
      ['HSE_WorkReference_ID', 'Work reference', 'ref', false, 'refs'], ['Owner_ID', 'Owner', 'ref', false, 'users'],
      ['WorkLocation', 'Lokasi kegiatan', 'text'], ['Activity', 'Aktivitas', 'text'], ['StatusNote', 'Catatan Status', 'text'],
    ],
    lines: {
      table: 'hse_hiraline', parent: 'HSE_HIRA_ID',
      fields: [
        ['SeqNo', 'No', 'number', true], ['WorkStep', 'Langkah kerja', 'text', true], ['Hazard', 'Bahaya', 'text', true],
        ['Consequence', 'Konsekuensi', 'text'], ['ExistingControl', 'Kontrol saat ini', 'text'],
        ['Likelihood', 'Likelihood', 'select', true, 'scale'], ['Severity', 'Severity', 'select', true, 'scale'],
        ['ControlMeasure', 'Kontrol tambahan', 'text'], ['ControlType', 'Hierarki kontrol', 'select', false, 'controls'],
        ['ResidualLikelihood', 'Residual likelihood', 'select', true, 'scale'], ['ResidualSeverity', 'Residual severity', 'select', true, 'scale'],
      ],
    },
  },
};
