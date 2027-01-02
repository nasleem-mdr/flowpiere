import React from 'react';

const ICONS = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  first: 'M6 5v14M19 5l-9 7 9 7',
  prev: 'M20 12H5M11 5l-7 7 7 7',
  next: 'M4 12h15M13 5l7 7-7 7',
  last: 'M18 5v14M5 5l9 7-9 7',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  check: 'M5 13l4 4 10-10',
  generate: 'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
};

// Warna dan bentuk ditulis sebagai style agar tidak ditimpa CSS global pada <button>
const VARIANTS = {
  nav: { background: '#ffffff', borderColor: '#22d3ee', color: '#0891b2' },
  add: { background: '#06b6d4', borderColor: '#0891b2', color: '#ffffff' },
  remove: { background: '#dc2626', borderColor: '#b91c1c', color: '#ffffff' },
};

export default function IconButton({ icon, label, variant = 'nav', disabled, size = 40, iconSize = Math.round(size * 0.6), ...props }) {
  const style = {
    ...VARIANTS[variant],
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: size,
    height: size,
    padding: 0,
    borderWidth: 2,
    borderStyle: 'solid',
    borderRadius: '50%',
    boxShadow: disabled ? 'none' : '0 4px 6px -1px rgba(0,0,0,0.12)',
    opacity: disabled ? 0.3 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
  return (
    <button type={props.type || 'button'} aria-label={label} title={label} disabled={disabled} className="transition hover:brightness-95 active:scale-95" style={style} {...props}>
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
    </button>
  );
}
