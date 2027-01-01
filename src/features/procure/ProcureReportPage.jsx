import React, { useEffect, useState } from 'react';
import { fetchAll } from '@/features/hse/shared/api/permitApi';
import SheetHeader from '@/features/hse/shared/components/SheetHeader';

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
    <div className="h-full overflow-auto bg-slate-50 p-2 text-neutral-900 sm:p-6" style={{ maxHeight: '100dvh' }}>
      <div className="border-2 border-cyan-300 bg-white">
        <SheetHeader title={title} text="Laporan evaluasi Rencana Kerja dan pembelian." />
        <div className="flex flex-wrap gap-2 p-4">
          <select aria-label="Laporan" className="rounded border border-cyan-300 p-2" value={name} onChange={(e) => setName(e.target.value)}>
            {Object.entries(REPORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <input type="number" aria-label="Tahun" className="w-28 rounded border border-cyan-300 p-2" value={year} onChange={(e) => setYear(e.target.value)} />
          <button type="button" className="rounded-lg border px-4 text-sm uppercase" disabled={!rows.length} onClick={csv}>Unduh CSV</button>
        </div>
        {error && <p role="alert" className="p-4 text-sm text-rose-700">{error}</p>}
        <div className="overflow-x-auto p-4">
          <table className="w-full text-sm">
            <thead><tr>{columns.map(([f, label]) => <th key={f} className="border-b-2 border-cyan-300 p-2 text-left">{label}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={r.id ?? i}>{columns.map(([f]) => <td key={f} className="border-b p-2">{show(r[f])}</td>)}</tr>)}</tbody>
          </table>
          {!rows.length && !error && <p className="p-2 text-sm">Tidak ada data.</p>}
        </div>
      </div>
    </div>
  );
}
