import React from 'react';
import { useSearchParams } from 'react-router-dom';

export const TABS = { kpi: 'HSE', cert: 'Certificate Exp' };

function HelmetIcon() {
  return (
    <svg className="hsed-icon" viewBox="0 0 104 104" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 50V42C14 22 26 10 40 7V30M64 30V7C78 10 90 22 90 42V50M40 7Q40 4 44 4H60Q64 4 64 7M52 6V30" />
      <rect x="5" y="50" width="94" height="10" rx="5" />
      <path d="M24 68H80Q89 68 89 77V88Q89 99 78 99H68Q62 99 58 92Q52 86 46 92Q42 99 36 99H26Q15 99 15 88V77Q15 68 24 68ZM15 76H5V90H15M89 76H99V90H89M26 80Q28 76 33 76H50M58 76H61" />
    </svg>
  );
}

// Papan header bersama: ikon, judul, angka utama, tombol tab, dan filter
export default function DashboardBoard({ stat, caption, children }) {
  const [params, setParams] = useSearchParams();
  const active = TABS[params.get('tab')] ? params.get('tab') : 'kpi';
  return (
    <header className="hsed-board">
      <div className="hsed-brand">
        <HelmetIcon />
        <div>
          <h1>Dashboard HSE</h1>
          <p className="hsed-streak"><strong>{stat}</strong><span>{caption[0]}<br />{caption[1]}</span></p>
        </div>
        <nav className="hsed-tabs" aria-label="Pilih dashboard">
          {Object.entries(TABS).map(([key, label]) => (
            // Filter tiap dashboard berbeda, jadi mulai bersih saat berpindah
            <button type="button" key={key} aria-current={active === key ? 'page' : undefined}
              onClick={() => setParams(key === 'kpi' ? {} : { tab: key }, { replace: true })}>{label}</button>
          ))}
        </nav>
      </div>
      <div className="hsed-filters">{children}</div>
    </header>
  );
}
