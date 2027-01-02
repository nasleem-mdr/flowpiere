import React, { useState } from 'react';
import DetailView from './DetailView';
import { fieldCls, fieldStyle } from './PermitHeaderForm';

export const LEVELS = [['L', 'Low'], ['M', 'Medium'], ['H', 'High'], ['E', 'Extreme']];
export const levelName = Object.fromEntries(LEVELS);
const TABS = [['list', 'Risk Matrix'], ['map', 'Peta Matriks']];
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Detail (child) dari Risk Level yang sedang dibuka
export default function RiskMatrixDetail({ level, cells, bands, busy, size, setSize, onChange }) {
  const [tab, setTab] = useState('list');
  const children = cells.filter((c) => c.level === level);
  const acceptable = (code) => !!bands.find((b) => b.RiskLevel === code)?.IsAcceptable;
  const resize = (field) => (e) => setSize((s) => ({ ...s, [field]: e.target.value }));

  const levelBadge = (cell) => (
    <span
      aria-label={`Risk Level read-only untuk Likelihood ${cell.likelihood}, Severity ${cell.severity}`}
      className="inline-block rounded px-2 py-0.5 text-xs font-semibold"
    >
      {levelName[cell.level] ?? cell.level}
    </span>
  );

  const fields = [
    { name: 'likelihood', label: 'Likelihood', type: 'number', readOnly: true },
    { name: 'severity', label: 'Severity', type: 'number', readOnly: true },
    { name: 'score', label: 'Skor', type: 'number', readOnly: true },
    { name: 'level', label: 'Risk Level', type: 'select', options: LEVELS },
    { name: 'acceptable', label: 'Acceptable', type: 'check', readOnly: true },
  ];
  const rows = children.map((c) => ({ ...c, key: c.id, score: c.likelihood * c.severity, acceptable: acceptable(c.level) }));

  const map = () => {
    if (!cells.length) return <p className="p-6 text-center text-sm text-neutral-500">Matriks belum dibuat.</p>;
    const severities = range(Math.max(...cells.map((c) => c.severity)));
    const at = new Map(cells.map((c) => [`${c.likelihood}-${c.severity}`, c]));
    return (
      <table className="rs-matrix w-full min-w-[560px] table-fixed text-sm">
        <thead><tr><th>Likelihood \ Severity</th>{severities.map((s) => <th key={s}>{s}</th>)}</tr></thead>
        <tbody>
          {range(Math.max(...cells.map((c) => c.likelihood))).reverse().map((l) => (
            <tr key={l}>
              <th>{l}</th>
              {severities.map((s) => {
                const cell = at.get(`${l}-${s}`);
                return (
                  <td key={s} className={cell ? `is-${cell.level}` : ''}>
                    {cell ? levelBadge(cell) : '-'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const tabs = (
    <div className="flex gap-4 overflow-x-auto">
      {TABS.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="whitespace-nowrap text-sm font-bold uppercase" style={{ padding: '8px 2px', borderBottom: `4px solid ${tab === k ? '#22d3ee' : '#e5e5e5'}` }}>{label}</button>
      ))}
    </div>
  );
  const sizes = (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {tab === 'map' && <span>{cells.length} sel</span>}
      <label className="flex items-center gap-1">Likelihood maks<input type="number" min="1" max="10" className={`${fieldCls} !w-20`} style={fieldStyle} value={size.likelihood} onChange={resize('likelihood')} /></label>
      <label className="flex items-center gap-1">Severity maks<input type="number" min="1" max="10" className={`${fieldCls} !w-20`} style={fieldStyle} value={size.severity} onChange={resize('severity')} /></label>
    </div>
  );

  return (
    <DetailView title={tabs} tools={sizes} fields={fields} rows={rows} busy={busy}
      onChange={(row, field, value) => onChange(cells.find((c) => c.id === row.id), value)}
      empty="Belum ada sel untuk level ini. Simpan Risk Level lalu tekan Generate Matrix."
      body={tab === 'map' ? <div className="overflow-x-auto">{map()}</div> : undefined} />
  );
}
