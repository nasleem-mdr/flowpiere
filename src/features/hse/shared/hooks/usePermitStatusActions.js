import { useCallback, useState } from 'react';

// Setelah disetujui. Sama dengan manualFlow() pada MPermit di org.nsoft.hse
const FLOW = { AC: ['SP', 'EX', 'CR'], SP: ['AC', 'EX', 'CR'], EX: ['CR'], CR: [] };
const ACTIONS = {
  SP: { label: 'Suspend', noteLabel: 'Alasan' },
  AC: { label: 'Aktifkan Kembali', noteLabel: 'Catatan revalidasi' },
  EX: { label: 'Expired' },
  CR: { label: 'Closure Review' },
};

export default function usePermitStatusActions({ doc, header, status, changeStatus, closePermit, showError }) {
  // null | { step: 'choose' } | { step: 'change', action, note } | { step: 'close' }
  const [dialog, setDialog] = useState(null);
  const cancel = useCallback(() => setDialog(null), []);

  const notEnded = !!header.EndTime && new Date(header.EndTime) > new Date();
  const actions = (FLOW[status] || []).map((to) => ({
    to, ...ACTIONS[to], blocked: to === 'EX' && notEnded ? 'belum lewat waktu selesai' : '',
  }));

  const askClose = () => {
    // Syarat validateClose di server: periksa dulu agar konfirmasi tidak berujung gagal
    const missing = [!header.IsWorkAreaChecked && 'Check Area Pekerjaan', !header.ClosureNote?.trim() && 'Closure Note'].filter(Boolean);
    if (missing.length) showError(`Lengkapi dulu sebelum Close: ${missing.join(', ')}`);
    else setDialog({ step: 'close' });
  };

  const closing = dialog?.step === 'close';
  return {
    isApproved: status in FLOW,
    canChange: actions.length > 0,
    askChange: () => setDialog({ step: 'choose' }),
    askSuspend: (note) => setDialog({ step: 'choose', to: 'SP', note }),
    askClose,
    choose: dialog?.step === 'choose'
      ? { actions, initialTo: dialog.to, initialNote: dialog.note, onCancel: cancel, onNext: (action, note) => setDialog({ step: 'change', action, note }) }
      : null,
    confirm: {
      isOpen: closing || dialog?.step === 'change',
      title: closing ? 'Close Permit' : dialog?.action?.label,
      message: closing
        ? `Permit ${doc?.DocumentNo} akan ${status === 'CR' ? '' : 'dipindah ke Closure Review lalu '}ditutup. Permit yang sudah ditutup tidak bisa dibuka lagi.`
        : `Status permit ${doc?.DocumentNo} akan diubah: ${dialog?.action?.label}.`,
      confirmLabel: closing ? 'Close' : 'Ya, ubah',
      onCancel: cancel,
      onConfirm: () => {
        setDialog(null);
        if (closing) closePermit();
        else changeStatus(dialog.action.to, dialog.note);
      },
    },
  };
}
