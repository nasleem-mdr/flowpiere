import React, { useEffect, useMemo, useState } from 'react';
import { fetchAll } from '@/shared/api/recordApi';
import TemplateLines from './TemplateLines';
import TemplateRecordPage from './TemplateRecordPage';

// Objek tetap agar tidak dibuat ulang tiap render
const NEW_PERSON = {};
const CERTIFICATE = [
  ['PersonnelRole', 'Peran kerja', 'text'], ['CertificateName', 'Nama sertifikat', 'text'], ['CertificateNo', 'No. sertifikat', 'text'],
  ['CertificateExpiry', 'Berlaku sampai', 'date'], ['IsBlockIfExpired', 'Tolak jika expired', 'check'],
];
const NEW_CERTIFICATE = { IsBlockIfExpired: false };
// Sama dengan beforeSave MPersonnelDetail
const validate = (line) => (['PersonnelRole', 'CertificateName', 'CertificateNo'].some((f) => String(line[f] ?? '').trim())
  ? '' : 'Isi Peran, Nama sertifikat, atau No. sertifikat.');
const nameOf = (line) => line.CertificateName || line.CertificateNo || line.PersonnelRole;

export default function PersonnelTemplateTab() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchAll('ad_user', '$filter=IsActive eq true&$select=Name&$orderby=Name')
      .then((list) => setUsers(list.map((u) => [u.id, u.Name])))
      .catch((e) => setError(e.message));
  }, []);
  const fields = useMemo(() => [
    // Nama boleh kosong: server mengisinya dari nama user
    ['AD_User_ID', 'User', 'select', true, users], ['Name', 'Nama', 'text'], ['CompanyName', 'Perusahaan', 'text'],
  ], [users]);
  return (
    <>
      {error && <p role="alert" className="hsed-alert">{error}</p>}
      <TemplateRecordPage title="Personnel Template" text="Daftarkan personel internal, lalu isi sertifikatnya pada tab di bawah."
        table="hse_personneltemplate" order="Name" fields={fields} defaults={NEW_PERSON}>
        {(person) => (person
          ? (
            <TemplateLines key={person.id} table="hse_personneldetail" parent={['HSE_PersonnelTemplate_ID', person.id]} fields={CERTIFICATE}
              order="Created" defaults={NEW_CERTIFICATE} title="Sertifikat" noun="sertifikat" nameOf={nameOf} validate={validate} minWidth={900} />
          )
          : <p className="border-t-2 border-cyan-300 p-6 text-center text-sm text-neutral-500">Simpan data personel dulu, lalu isi sertifikatnya di sini.</p>)}
      </TemplateRecordPage>
    </>
  );
}
