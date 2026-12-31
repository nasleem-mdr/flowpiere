import React, { useEffect, useRef, useState } from 'react';
import Field from './Field';
import IconButton from './IconButton';
import { fixedResidual } from '../utils/hseUtils';

// Jarak ditulis sebagai style agar tidak ditimpa CSS global
const barStyle = { padding: '14px clamp(16px, 4vw, 32px)' };
const bodyStyle = { padding: '24px clamp(16px, 4vw, 32px) 32px' };

// Gaya input di dalam Field
const gridCls = [
  'grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4',
  '[&_input]:!px-3 [&_select]:!px-3 [&_textarea]:!px-3',
  '[&_input]:!py-2 [&_select]:!py-2 [&_textarea]:!py-2',
  '[&_input]:border-cyan-300 [&_select]:border-cyan-300 [&_textarea]:border-cyan-300',
  '[&_input]:!bg-white [&_select]:!bg-white [&_textarea]:!bg-white',
  '[&_input:disabled]:!bg-neutral-200 [&_select:disabled]:!bg-neutral-200 [&_textarea:disabled]:!bg-neutral-200',
].join(' ');

export default function HiraLines({ form }) {
  const { lines, rows, options, id, doc, busy, linesOpen, addRow, editRow, dropRow } = form;
  const [page, setPage] = useState(0);
  const jumpToNew = useRef(false);

  const total = rows.length;
  const index = Math.max(0, Math.min(page, total - 1));
  const row = rows[index];
  const isJsa = lines?.table === 'hse_jsaline';

  // Ganti dokumen: kembali ke halaman pertama
  useEffect(() => setPage(0), [id]);

  // Setelah tambah: buka halaman bahaya yang baru
  useEffect(() => {
    if (jumpToNew.current) {
      jumpToNew.current = false;
      setPage(total - 1);
    }
  }, [total]);

  const add = () => {
    jumpToNew.current = true;
    addRow();
  };

  return (
    <section className="border-t-2 border-cyan-300">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-cyan-300" style={barStyle}>
        <h2 className="font-bold uppercase">Detail bahaya</h2>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-3 sm:gap-8">
        <IconButton icon="plus" label="Tambah bahaya" variant="add" disabled={!linesOpen || busy} onClick={add} />
          <nav aria-label="Halaman detail bahaya" className="flex items-center gap-1 sm:gap-2">
            <IconButton icon="first" label="Bahaya pertama" disabled={index === 0} onClick={() => setPage(0)} />
            <IconButton icon="prev" label="Bahaya sebelumnya" disabled={index === 0} onClick={() => setPage(index - 1)} />
            <span className="min-w-12 text-center text-lg text-cyan-500" aria-live="polite">{total ? index + 1 : 0} / {total}</span>
            <IconButton icon="next" label="Bahaya berikutnya" disabled={index >= total - 1} onClick={() => setPage(index + 1)} />
            <IconButton icon="last" label="Bahaya terakhir" disabled={index >= total - 1} onClick={() => setPage(total - 1)} />
          </nav>
        </div>
      </div>

      {!row ? (
        <p className="text-center text-sm text-neutral-500" style={bodyStyle}>{doc ? 'Belum ada detail bahaya.' : 'Simpan header dulu, lalu tambahkan bahaya.'}</p>
      ) : (
        <div key={row.key} className={gridCls} style={bodyStyle}>
          {lines.fields.map((f) => {
            const fixed = isJsa && f[0] === 'ResidualRisk' ? fixedResidual(row) : null;
            return (
              <Field key={f[0]} field={fixed === null ? f : [f[0], f[1], 'select', false, 'jsaRisk']} values={row} options={options}
                value={fixed ?? row[f[0]]} disabled={!linesOpen || fixed !== null} onChange={(v) => editRow(row.key, f[0], v)} />
            );
          })}
          <div className="flex items-end justify-between gap-2 text-sm">
            {isJsa ? (
              <span className="text-rose-700">{!row.dirty && row.InitialRisk && !row.acceptable ? 'Risiko residual belum dapat diterima' : ''}</span>
            ) : row.risk && !row.dirty ? (
              <dl>
                <div className="flex gap-1"><dt>Risiko:</dt><dd className="font-semibold">{row.risk[0]}</dd></div>
                <div className="flex gap-1"><dt>Residual Risk:</dt><dd className="font-semibold">{row.risk[1]}</dd></div>
              </dl>
            ) : (
              <span className="text-neutral-500">Risiko dihitung saat disimpan</span>
            )}
            {linesOpen && <IconButton icon="minus" label="Hapus bahaya" variant="remove" disabled={busy} onClick={() => dropRow(row)} />}
          </div>
        </div>
      )}
    </section>
  );
}