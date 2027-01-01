import React from 'react';
import { TbChevronLeft, TbChevronLeftPipe, TbChevronRight, TbChevronRightPipe } from 'react-icons/tb';

// Navigator dokumen di toolbar: First, Prev, [pemilih], Next, Last mengikuti urutan daftar.
// `children` adalah pemilih record yang diapit tombol-tombolnya.
export default function RecordNav({ ids, current, onOpen, disabled, children }) {
  const index = ids.findIndex((id) => String(id) === String(current));
  const button = (Icon, label, target) => (
    <button type="button" aria-label={label} title={label} onClick={() => onOpen(target)}
      disabled={disabled || target === undefined || String(target) === String(current)}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
  // Dokumen baru (index -1): Prev nonaktif, Next membuka record teratas
  return (
    <div className="record-nav">
      {button(TbChevronLeftPipe, 'First', ids[0])}
      {button(TbChevronLeft, 'Prev', ids[index - 1])}
      {children}
      {button(TbChevronRight, 'Next', ids[index + 1])}
      {button(TbChevronRightPipe, 'Last', ids[ids.length - 1])}
    </div>
  );
}
