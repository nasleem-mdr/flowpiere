import React, { useState } from 'react';
import { COLOR, RADIUS } from '@/utils/styleTokens';
import { parseNumberID } from '@/utils/lineAmount';

// Total baris yang bisa diedit langsung.
//   value    : jumlah baris saat ini (number)
//   onCommit : dipanggil dengan angka baru saat user selesai mengetik (Enter / blur)
//   edited   : true bila total ini hasil ketikan manual (diberi penanda tipis)
//
// Saat tidak fokus tampil terformat (25.000); saat fokus tampil angka mentah
// supaya mudah diketik. Esc membatalkan perubahan.
const fmt = (n) => (Number(n) || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

const LineTotalInput = ({ value, onCommit, edited = false, disabled = false, style }) => {
  const [text, setText] = useState(null); // null = tidak sedang mengedit

  const commit = () => {
    if (text == null) return;
    const n = parseNumberID(text);
    setText(null);
    if (n != null && n >= 0 && Math.abs(n - value) > 0.000001) onCommit(n);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={text ?? fmt(value)}
      title={edited ? 'Total diisi manual — harga satuan dihitung otomatis' : 'Ketik total untuk menghitung harga satuan otomatis'}
      onFocus={(e) => { setText(String(Math.round(value * 100) / 100).replace('.', ',')); e.target.select(); }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') { setText(null); e.currentTarget.blur(); }
      }}
      style={{
        width: '100px', boxSizing: 'border-box', textAlign: 'right', padding: '5px 8px',
        fontSize: '13px', fontWeight: 700, color: COLOR.textDk, outline: 'none',
        border: `1.5px solid ${edited ? COLOR.primary : COLOR.border}`,
        borderRadius: RADIUS.sm, background: disabled ? '#f3f4f6' : '#fff',
        ...style,
      }}
    />
  );
};

export default LineTotalInput;
