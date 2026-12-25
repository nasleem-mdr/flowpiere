import React, { useEffect } from 'react';
import '@/css/ConfirmModal.css';

export default function ConfirmModal({ isOpen, title, message, confirmLabel, onConfirm, onCancel }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onCancel]);
  if (!isOpen) return null;
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-accent-bar" />
        <div className="modal-body">
          <div className="modal-title">{title}</div>
          <div className="modal-message">{message}</div>
        </div>
        <div className="modal-divider" />
        <div className="modal-footer">
          <button type="button" className="modal-btn-cancel" autoFocus onClick={onCancel}>Batal</button>
          <button type="button" className="modal-btn-confirm" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
