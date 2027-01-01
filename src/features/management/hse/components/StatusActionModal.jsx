import React, { useEffect, useState } from 'react';
import '@/css/ConfirmModal.css';

// Pilihan aksi sebelum konfirmasi ubah status
export default function StatusActionModal({ actions, initialTo = '', initialNote = '', onNext, onCancel }) {
  const [to, setTo] = useState(initialTo);
  const [note, setNote] = useState(initialNote);
  const action = actions.find((a) => a.to === to);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="Pilihan Aksi" onClick={(e) => e.stopPropagation()}>
        <div className="modal-accent-bar" />
        <div className="modal-body" style={{ textAlign: 'left' }}>
          <div className="modal-title">Pilihan Aksi</div>
          {actions.map((a) => (
            <label key={a.to} className="flex items-center gap-3 text-sm" style={{ padding: '8px 0', opacity: a.blocked ? 0.5 : 1 }}>
              <input type="radio" name="permit-action" checked={to === a.to} disabled={!!a.blocked} onChange={() => setTo(a.to)} />
              <span>{a.label}{a.blocked && ` (${a.blocked})`}</span>
            </label>
          ))}
          {action && (
            <label className="flex flex-col gap-1 text-sm" style={{ paddingTop: 8 }}>
              <span>{action.noteLabel || 'Catatan (opsional)'}{action.noteLabel && ' *'}</span>
              <textarea rows={3} maxLength={2000} className="w-full rounded-md border border-slate-300 bg-white text-sm" style={{ padding: 8 }} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          )}
        </div>
        <div className="modal-divider" />
        <div className="modal-footer">
          <button type="button" className="modal-btn-cancel" onClick={onCancel}>Batal</button>
          <button type="button" className="modal-btn-confirm" disabled={!action || (!!action.noteLabel && !note.trim())} style={{ opacity: !action || (action.noteLabel && !note.trim()) ? 0.4 : 1 }} onClick={() => onNext(action, note.trim())}>Lanjut</button>
        </div>
      </div>
    </div>
  );
}
