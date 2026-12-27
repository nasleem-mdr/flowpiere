import React, { useState } from 'react';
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

  const levelSelect = (cell, readOnly = false) => {
    if (readOnly) {
      return (
        <span
          aria-label={`Risk Level read-only untuk Likelihood ${cell.likelihood}, Severity ${cell.severity}`}
          className="inline-block rounded px-2 py-0.5 text-xs font-semibold"
        >
          {levelName[cell.level] ?? cell.level}
        </span>
      );
    }

    return (
      <select
        aria-label={`Risk Level untuk Likelihood ${cell.likelihood}, Severity ${cell.severity}`}
        className={fieldCls}
        style={fieldStyle}
        disabled={busy}
        value={cell.level}
        onChange={(e) => onChange(cell, e.target.value)}
      >
        {LEVELS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    );
  };

  const list = () => (
    <table className="w-full min-w-[560px] text-sm">
      <thead><tr>{['Likelihood', 'Severity', 'Skor', 'Risk Level', 'Acceptable'].map((h) => <th key={h} className="p-1 text-center font-normal">{h}</th>)}</tr></thead>
      <tbody>
        {children.map((cell) => (
          <tr key={cell.id}>
            <td className="p-1 text-center">{cell.likelihood}</td>
            <td className="p-1 text-center">{cell.severity}</td>
            <td className="p-1 text-center">{cell.likelihood * cell.severity}</td>
            <td className="w-48 p-1">{levelSelect(cell)}</td>
            <td className="p-1 text-center"><input type="checkbox" aria-label="Acceptable" className="size-5 accent-cyan-500" checked={acceptable(cell.level)} disabled readOnly /></td>
          </tr>
        ))}
        {!children.length && <tr><td colSpan={5} className="p-6 text-center text-neutral-500">
          Belum ada sel untuk level ini. Simpan Risk Level lalu tekan Generate Matrix.
        </td></tr>}
      </tbody>
    </table>
  );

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
                    {cell ? levelSelect(cell, true) : '-'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y-2 border-cyan-300" style={{ padding: '10px clamp(16px, 4vw, 56px)' }}>
        <div className="flex gap-4 overflow-x-auto">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="whitespace-nowrap text-sm font-bold uppercase" style={{ padding: '8px 2px', borderBottom: `4px solid ${tab === k ? '#22d3ee' : '#e5e5e5'}` }}>{label}</button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span>{tab === 'list' ? `${children.length} record` : `${cells.length} sel`}</span>
          <label className="flex items-center gap-1">Likelihood maks<input type="number" min="1" max="10" className={`${fieldCls} !w-20`} style={fieldStyle} value={size.likelihood} onChange={resize('likelihood')} /></label>
          <label className="flex items-center gap-1">Severity maks<input type="number" min="1" max="10" className={`${fieldCls} !w-20`} style={fieldStyle} value={size.severity} onChange={resize('severity')} /></label>
        </div>
      </div>
      <div className="overflow-x-auto" style={{ padding: '12px clamp(16px, 4vw, 56px) 24px' }}>
        {tab === 'list' ? list() : map()}
      </div>
    </section>
  );
}