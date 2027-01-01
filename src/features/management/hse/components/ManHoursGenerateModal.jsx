import React, { useEffect, useState } from 'react';
import { today, toDisplayDate } from '../utils/manHoursFormat';

export default function ManHoursGenerateModal({ standards, busy, message, onGenerate, onClose }) {
  // Default: tanggal 1 sampai akhir bulan berjalan
  const [range, setRange] = useState(() => {
    const now = new Date();
    const day = (month, date) => new Date(now.getFullYear(), month, date).toLocaleDateString('en-CA');
    return { from: day(now.getMonth(), 1), to: day(now.getMonth() + 1, 0) };
  });
  const [sent, setSent] = useState(false);
  const set = (field) => (e) => { setRange((r) => ({ ...r, [field]: e.target.value })); setSent(false); };
  // Proses di org.nsoft.hse menolak tanggal di masa depan, jadi yang dikirim dibatasi sampai hari ini
  const now = today();
  const until = range.to > now ? now : range.to;
  let invalid = '';
  if (range.from > range.to) invalid = 'Tanggal akhir harus sama atau setelah tanggal mulai.';
  else if (range.from > now) invalid = 'Tanggal mulai tidak boleh di masa depan.';
  else if (range.from && until && Number(range.from.slice(0, 4)) + 1 + range.from.slice(4) < until) invalid = 'Rentang maksimal 1 tahun.';
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const submit = (e) => {
    e.preventDefault();
    setSent(true);
    onGenerate(range.from, until);
  };
  return (
    <div className="modal-backdrop">
      <div className="modal-card mh-modal" role="dialog" aria-modal="true" aria-labelledby="mh-generate-title">
        <h2 id="mh-generate-title">Generate Daily Man Hours</h2>
        <p>Dibuat untuk {standards.length} organisasi yang punya angka standar, Senin–Jumat. Hari libur dan tanggal yang sudah ada dilewati.</p>
        {!busy && !standards.length && <p role="alert" className="hsed-alert">Belum ada angka standar. Isi dulu lewat Setup Standar.</p>}
        {sent && message && <p role="alert" className={message.error ? 'hsed-alert' : 'mh-ok'}>{message.text}</p>}
        <form onSubmit={submit}>
          <label><span>Tanggal mulai</span><input type="date" required autoFocus max={now} value={range.from} onChange={set('from')} /></label>
          <label><span>Tanggal akhir</span><input type="date" required min={range.from} value={range.to} onChange={set('to')} /></label>
          {invalid && <p role="alert" className="hsed-alert">{invalid}</p>}
          {!invalid && range.to > now && <p>Hanya sampai hari ini ({toDisplayDate(now)}) yang dibuat. Generate lagi nanti untuk sisa tanggalnya.</p>}
          <div className="mh-modal-actions">
            <button type="button" className="mh-btn is-plain" onClick={onClose}>Tutup</button>
            <button type="submit" className="mh-btn" disabled={busy || !!invalid || !standards.length}>{busy ? 'Memproses…' : 'Generate'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
