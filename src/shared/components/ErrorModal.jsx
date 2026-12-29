import React, { useEffect } from 'react';

const backdrop = { position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.5)' };
const box = { width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', background: '#fff', color: '#171717', borderRadius: 10, padding: 20, borderTop: '5px solid #c62828' };
const text = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '12px 0', fontSize: 14 };
const button = { float: 'right', padding: '8px 20px', borderRadius: 6, background: '#171717', color: '#fff', border: 0, cursor: 'pointer' };

export default function ErrorModal({ error, onClose }) {
  useEffect(() => {
    if (!error) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [error, onClose]);

  if (!error) return null;
  return (
    <div style={backdrop}>
      <div style={box} role="alertdialog" aria-modal="true" aria-label={error.title}>
        <h3 style={{ margin: 0 }}>{error.title}</h3>
        <p style={text}>{error.message}</p>
        {error.raw && error.raw !== error.message && (
          <details style={text}><summary>Detail teknis</summary>{error.raw}</details>
        )}
        <button type="button" autoFocus style={button} onClick={onClose}>Tutup</button>
      </div>
    </div>
  );
}
