import React, { useEffect, useState } from 'react';
import { fetchAll } from '@/shared/api/recordApi';
import useFillHeight from '@/shared/hooks/useFillHeight';
import '@/css/PermitContainer.css';
import '@/css/Procure.css';

const REPORTS = {
  nsp_rv_planrealization: ['Rencana vs Realisasi', 'DateDoc', [['DocumentNo', 'No. RK'], ['C_Activity_ID', 'Departemen'], ['NSP_ScopeName', 'Lingkup'], ['Description', 'Kebutuhan'], ['NSP_QtyPlan', 'Rencana'], ['NSP_QtySurvey', 'Survey'], ['NSP_SurveyResult', 'Hasil Survey'], ['NSP_QtyFPB', 'FPB'], ['NSP_QtyPO', 'PO'], ['NSP_QtyReceived', 'Diterima'], ['NSP_AmtPO', 'Nilai PO'], ['NSP_LeadDays', 'Hari']]],
  nsp_rv_outsideplan: ['Pembelian di Luar RK', 'NSP_Month', [['NSP_Month', 'Bulan'], ['C_Activity_ID', 'Departemen'], ['NSP_POLines', 'Baris PO'], ['NSP_OutsideLines', 'Di Luar RK'], ['NSP_AmtPO', 'Nilai PO'], ['NSP_AmtOutside', 'Nilai di Luar'], ['NSP_PctOutside', '%']]],
};

const show = (v) => v?.identifier ?? (typeof v === 'number' ? v.toLocaleString('id-ID') : String(v ?? '').replace(/T.*Z$/, ''));

export default function ProcureReportPage() {
  const [name, setName] = useState('nsp_rv_planrealization');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [title, dateColumn, columns] = REPORTS[name];
  const [pageRef, pageHeight] = useFillHeight();
  useEffect(() => {
    let live = true;
    setRows([]); setError('');
    fetchAll(name, `$filter=${dateColumn} ge '${year}-01-01' and ${dateColumn} le '${year}-12-31'&$orderby=${dateColumn}`)
      .then((r) => live && setRows(r)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [name, dateColumn, year]);
  const csv = () => {
    const quote = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const text = [columns.map((c) => c[1]), ...rows.map((r) => columns.map(([f]) => show(r[f])))].map((l) => l.map(quote).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `${name}-${year}.csv` }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <div ref={pageRef} className="permit-page proc-page bg-slate-50 text-neutral-900" style={{ height: pageHeight }}>
      <div className="permit-wrap">
        <div className="permit-toolbar">
          <div className="permit-title">
            <h1 className="font-bold uppercase">{title}</h1>
            <p>Laporan evaluasi Rencana Kerja dan pembelian.</p>
          </div>
          <select aria-label="Laporan" className="border border-slate-300 bg-white" value={name} onChange={(e) => setName(e.target.value)}>
            {Object.entries(REPORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <input type="number" aria-label="Tahun" className="w-24 border border-slate-300 bg-white" value={year} onChange={(e) => setYear(e.target.value)} />
          <button type="button" className="permit-btn border border-slate-900 disabled:opacity-40" disabled={!rows.length} onClick={csv}>Unduh CSV</button>
        </div>
        {error && <p role="alert" className="permit-alert bg-rose-50 text-rose-700">{error}</p>}
        <section className="permit-detail border border-slate-300 bg-white">
          <div className="permit-table">
            <table className="w-full">
              <thead><tr>{columns.map(([f, label]) => <th key={f}>{label}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => <tr key={r.id ?? i}>{columns.map(([f]) => <td key={f}>{show(r[f])}</td>)}</tr>)}
                {!rows.length && !error && <tr><td className="permit-empty" colSpan={columns.length}>Tidak ada data.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="permit-count border-t border-slate-300">{rows.length} record</p>
        </section>
      </div>
    </div>
  );
}
