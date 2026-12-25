import React from 'react';

export default function SeoHeader() {
  return (
    <header className="seo-head">
      <div>
        <h1>SAFETY ENVIRONMENT OBSERVATION</h1>
        <p>Semua karyawan dapat membantu terciptanya kondisi aman saat bekerja dengan ikut berpartisipasi aktif melalui SEO.</p>
      </div>
      <svg viewBox="0 0 120 130" role="img" aria-label="Helm dan kacamata keselamatan" stroke="#222" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M10 56C12 28 32 10 60 10s48 18 50 46Z" fill="#ffd814" />
        <path d="M46 13v34M74 13v34" fill="none" />
        <rect x="4" y="56" width="112" height="12" rx="6" fill="#ffd814" />
        <path d="M4 92h10v18H4zM106 92h10v18h-10z" fill="#666" />
        <path d="M14 96c0-20 92-20 92 0 0 17-10 27-24 27-12 0-14-11-22-11s-10 11-22 11c-14 0-24-10-24-27Z" fill="#e5e7eb" />
        <path d="M26 101c0-9 5-11 14-11M52 90h4" fill="none" />
      </svg>
    </header>
  );
}
