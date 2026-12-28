import React from 'react';
import HiraPage from './HiraPage';

// JSA memakai lembar dan detail bahaya yang sama dengan HIRA
export default function JsaPage() {
  return <HiraPage key="jsa" kind="jsa" heading="Job Safety Analysis" text="Pengganti HIRA untuk pekerjaan yang belum punya HIRA." />;
}
