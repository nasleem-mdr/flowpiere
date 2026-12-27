import React, { useEffect, useState } from 'react';
import { num, toDisplayDate } from '../utils/manHoursFormat';
import { totalHours } from '../hooks/useManHours';

export default function ManHoursReviewConfirmModal({ row, dirty, busy, message, onConfirm, onClose }) {
  const [note, setNote] = useState(row.Description);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const submit = async (e) => {
    e.preventDefault();
    setSent(true);
    if (await onConfirm(note.trim())) onClose();
  };
  return (
    <div className="modal-backdrop">
      <div className="modal-card mh-modal" role="dialog" aria-modal="true" aria-labelledby="mh-review-title">
        <h2 id="mh-review-title">Review Man Hours</h2>
        <p>{row.orgName}, {toDisplayDate(row.DateDoc)}: <strong>{num(totalHours(row))} jam</strong> akan ditandai sudah direview.</p>
        {dirty && <p>Perubahan angka yang belum disimpan ikut tersimpan.</p>}
        {sent && !busy && message?.error && <p role="alert" className="hsed-alert">{message.text}</p>}
        <form onSubmit={submit}>
          <label><span>Catatan</span><textarea rows={4} maxLength={255} autoFocus value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="mh-modal-actions">
            <button type="button" className="mh-btn is-plain" onClick={onClose}>Batal</button>
            <button type="submit" className="mh-btn" disabled={busy}>{busy ? 'Menyimpan…' : 'Review'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
