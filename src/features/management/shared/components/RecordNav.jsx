import React from 'react';
import './RecordNav.css';
import { TbChevronLeft, TbChevronLeftPipe, TbChevronRight, TbChevronRightPipe } from 'react-icons/tb';

// Navigator dokumen di toolbar: First, Prev, [pemilih], Next, Last mengikuti urutan daftar.
// `children` adalah pemilih record yang diapit tombol-tombolnya.
export default function RecordNav({ ids, current, onOpen, disabled, children, targets }) {
  const index = ids.findIndex((id) => String(id) === String(current));
  const button = (Icon, label, target) => (
    <button type="button" aria-label={label} title={label} onClick={() => onOpen(target)}
      disabled={disabled || target === undefined || String(target) === String(current)}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
  // `targets` [first, prev, next, last] menimpa urutan daftar (mis. navigasi bulan)
  const [first, prev, next, last] = targets || [ids[0], ids[index - 1], ids[index + 1], ids[ids.length - 1]];
  // Dokumen baru (index -1): Prev nonaktif, Next membuka record teratas
  return (
    <div className="record-nav">
      {button(TbChevronLeftPipe, 'First', first)}
      {button(TbChevronLeft, 'Prev', prev)}
      {children}
      {button(TbChevronRight, 'Next', next)}
      {button(TbChevronRightPipe, 'Last', last)}
    </div>
  );
}
