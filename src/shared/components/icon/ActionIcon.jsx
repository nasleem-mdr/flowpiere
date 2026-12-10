// @/shared/components/icon/ActionIcons.jsx

const base = (size) => ({
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    focusable: "false",
    style: { display: "block", flexShrink: 0 },
  });
  
  // Spinner: berputar lewat SMIL, tidak butuh CSS tambahan
  export const SpinnerIcon = ({ size = 16, ...props }) => (
    <svg {...base(size)} {...props}>
      <circle cx="12" cy="12" r="9" opacity="0.25" />
      <path d="M12 3a9 9 0 0 1 9 9">
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 12 12"
          to="360 12 12"
          dur="0.8s"
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
  
  // Excel: lembar dokumen dengan sudut terlipat dan huruf X
  export const ExcelIcon = ({ size = 16, ...props }) => (
    <svg {...base(size)} {...props}>
      <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" />
      <path d="M14 2v5h5" />
      <path d="M9.5 12.5l5 5" />
      <path d="M14.5 12.5l-5 5" />
    </svg>
  );
  
  // Void: lingkaran dengan garis miring (simbol larangan)
  export const VoidIcon = ({ size = 18, color = "#ff5252", strokeWidth = 2.8, ...props }) => (
    <svg {...base(size)} stroke={color} strokeWidth={strokeWidth} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6l12.8 12.8" />
    </svg>
  );

export const PrintIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6" y="2" width="12" height="6" rx="1" fill="#fff" stroke="#2f2f9e" strokeWidth="1.5" />
      <rect x="2" y="8" width="20" height="9" rx="2" fill="#2f2f9e" />
      <rect x="6" y="14" width="12" height="8" rx="1" fill="#fff" stroke="#2f2f9e" strokeWidth="1.5" />
    </svg>
  );
  
export const NewDocIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#2f2f9e" />
      <path d="M14 2v5h5" fill="#8a8ad8" />
      <path d="M12 11v6M9 14h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
// Tambahkan ke @/shared/components/icon/ActionIcons.jsx

// ✏️ Edit: pensil
export const EditIcon = ({ size = 16, ...props }) => (
  <svg {...base(size)} {...props}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />
    <path d="M15 5l4 4" />
  </svg>
);

// 🔁 Revisi: dua panah berputar (ulang/ajukan kembali)
export const RevisiIcon = ({ size = 16, ...props }) => (
  <svg {...base(size)} {...props}>
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="M7 22l-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </svg>
);

// 👁️ Preview: mata
export const PreviewIcon = ({ size = 16, ...props }) => (
  <svg {...base(size)} {...props}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
// 🔀 Workflow: tiga node dengan percabangan
export const WorkflowIcon = ({ size = 16, ...props }) => (
  <svg {...base(size)} {...props}>
    <rect x="3" y="3" width="6" height="6" rx="1" />
    <rect x="15" y="15" width="6" height="6" rx="1" />
    <rect x="15" y="3" width="6" height="6" rx="1" />
    <path d="M9 6h6" />
    <path d="M6 9v6a3 3 0 0 0 3 3h6" />
  </svg>
);

import React from 'react';

/**
 * Ikon aksi (pengganti emoji 🗑️ ✅ ← 💾).
 * - Ukuran default 1em, jadi otomatis mengikuti font-size teks/tombol di sekitarnya.
 * - Warna mengikuti `color` CSS induk (currentColor), kecuali CheckIcon yang default hijau.
 * - Dekoratif (aria-hidden): beri `title` / aria-label pada tombol pembungkusnya.
 */
const baseProps = (size, className, style) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  className,
  style: { display: 'inline-block', verticalAlign: '-0.125em', flexShrink: 0, ...style },
  'aria-hidden': true,
  focusable: 'false',
});

const strokeProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

/** 🗑️ Hapus */
export function TrashIcon({ size = '1em', className, style }) {
  return (
    <svg {...baseProps(size, className, style)} {...strokeProps}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

/** ✅ Ya / aktif (kotak hijau dengan centang putih; ganti warna lewat prop `color`) */
export function VerifyIcon({ size = '1em', color = '#2e7d32', className, style }) {
  return (
    <svg {...baseProps(size, className, style)}>
      <rect x="2" y="2" width="20" height="20" rx="5" fill={color} />
      <path
        d="M7 12.5l3.2 3.2L17 8.8"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** ← Kembali */
export function ArrowLeftIcon({ size = '1em', className, style }) {
  return (
    <svg {...baseProps(size, className, style)} {...strokeProps}>
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  );
}

/** 💾 Simpan */
export function SaveIcon({ size = '1em', className, style }) {
  return (
    <svg {...baseProps(size, className, style)} {...strokeProps}>
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </svg>
  );
}
export const WarningIcon = ({
  size = 24,
  color = '#F59E0B',
  fillOpacity = 0.15,
  strokeWidth = 2,
  className = '',
  ...props
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
        fill={color}
        fillOpacity={fillOpacity}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="12"
        y1="9"
        x2="12"
        y2="13"
        stroke={color}
        strokeWidth={strokeWidth + 0.2}
        strokeLinecap="round"
      />
      <circle cx="12" cy="17" r="1.2" fill={color} />
    </svg>
  );
};
