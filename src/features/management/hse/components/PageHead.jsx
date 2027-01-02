import React from 'react';

export const sidePadding = 'clamp(16px, 4vw, 56px)';

// Kepala kartu: helm dan judul di kiri, navigasi serta tombol bulat di kanan
export default function PageHead({ title, text, children }) {
  return (
    <header className="flex flex-wrap items-center gap-3 border-b-2 border-cyan-300" style={{ padding: `16px ${sidePadding}` }}>
      <svg width="40" height="40" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#e3b505" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M8 24c0-22 32-22 32 0M5 24h38v5H5zM19 9v11M29 9v11M7 35h34c0 12-14 10-17 4-3 6-17 8-17-4z" />
      </svg>
      {/* margin lewat style: mr-auto tertimpa reset global * { margin: 0 } */}
      <div style={{ marginRight: 'auto' }}>
        <h1 className="text-xl font-bold uppercase" style={{ margin: 0 }}>{title}</h1>
        <p className="text-sm" style={{ margin: 0 }}>{text}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </header>
  );
}

// Baris judul bagian detail dengan garis bawah tebal
export function SectionBar({ title, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-y-2 border-cyan-300" style={{ padding: `10px ${sidePadding}` }}>
      {typeof title === 'string'
        ? <span className="text-sm font-bold uppercase" style={{ padding: '8px 2px', borderBottom: '4px solid #22d3ee' }}>{title}</span>
        : title}
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
