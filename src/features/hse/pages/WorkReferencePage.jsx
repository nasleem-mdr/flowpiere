import React from 'react';
import useHseDocument from '../shared/hooks/useHseDocument';
import HseSheet from '../shared/components/HseSheet';
import WorkReferenceFields from '../shared/components/WorkReferenceFields';

const HEADER = {
  title: 'REFERENSI PEKERJAAN',
  text: 'Formulir ini dipakai untuk mendaftarkan referensi pekerjaan yang akan digunakan pada HIRA, Permit ataupun SEO.',
};

export default function WorkReferencePage() {
  const form = useHseDocument('workReference');
  return (
    <HseSheet form={form} header={HEADER}>
      <WorkReferenceFields form={form} />
    </HseSheet>
  );
}
