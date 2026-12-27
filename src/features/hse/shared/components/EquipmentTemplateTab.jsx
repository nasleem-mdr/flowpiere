import React from 'react';
import TemplateLines from './TemplateLines';
import TemplateRecordPage from './TemplateRecordPage';

const PERMIT_TYPES = 'HW=Hot Work,CW=Cold Work,WH=Work at Height,CS=Confined Space,EL=Electrical / LOTO,EX=Excavation,LF=Lifting Operation,GW=General Work'
  .split(',').map((x) => x.split('='));

const TEMPLATE = [
  ['PermitType', 'Jenis Permit', 'select', true, PERMIT_TYPES], ['SeqNo', 'Urutan', 'number', true],
  ['Name', 'Nama', 'text', true], ['IsCertificateRequired', 'Wajib sertifikat', 'check'],
];
const UNIT = [
  ['Value', 'Kode', 'text', true], ['Name', 'Nama alat', 'text', true], ['IsCertificateRequired', 'Wajib sertifikat', 'check'],
  ['CertificateName', 'Nama sertifikat', 'text'], ['CertificateNo', 'No. sertifikat', 'text'],
  ['CertificateExpiry', 'Berlaku sampai', 'date'], ['Description', 'Keterangan', 'text'], ['IsOutOfService', 'Rusak / tidak dipakai', 'check'],
];
const TEMPLATE_DEFAULTS = { SeqNo: 10, IsCertificateRequired: true };

export default function EquipmentTemplateTab() {
  return (
    <TemplateRecordPage title="Equipment Template" text="Atur jenis alat per Permit, lalu daftarkan unit alatnya pada tab di bawah."
      table="hse_equipmenttemplate" order="PermitType,SeqNo" fields={TEMPLATE} defaults={TEMPLATE_DEFAULTS}>
      {(template) => (template
        ? (
          <TemplateLines key={template.id} table="hse_equipment" parent={['HSE_EquipmentTemplate_ID', template.id]} fields={UNIT} order="Value"
            defaults={{ IsCertificateRequired: template.IsCertificateRequired, IsOutOfService: false }}
            title="Unit Equipment" noun="unit" nameOf={(unit) => unit.Name} />
        )
        : <p className="border-t-2 border-cyan-300 p-6 text-center text-sm text-neutral-500">Simpan template dulu, lalu isi unit alatnya di sini.</p>)}
    </TemplateRecordPage>
  );
}
