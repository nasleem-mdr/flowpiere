import React, { useEffect, useMemo, useState } from 'react';
import { fetchAll } from '../api/permitApi';
import TemplateRecordPage from './TemplateRecordPage';

// Objek tetap agar tidak dibuat ulang tiap render
const NEW_PERSON = {};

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
    ['AD_User_ID', 'User', 'select', true, users], ['Name', 'Nama', 'text'], ['PersonnelRole', 'Peran kerja', 'text'],
    ['CompanyName', 'Perusahaan', 'text'], ['CertificateName', 'Nama sertifikat', 'text'],
    ['CertificateNo', 'No. sertifikat', 'text'], ['CertificateExpiry', 'Berlaku sampai', 'date'],
  ], [users]);
  return (
    <>
      {error && <p role="alert" className="hsed-alert">{error}</p>}
      <TemplateRecordPage title="Personnel Template" text="Daftar personel internal beserta sertifikatnya untuk dipilih di Permit."
        table="hse_personneltemplate" order="Name" fields={fields} defaults={NEW_PERSON} />
    </>
  );
}
