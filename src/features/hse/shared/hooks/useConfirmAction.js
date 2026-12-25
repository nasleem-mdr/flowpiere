import { useCallback, useState } from 'react';

// Ajukan dan Tutup baru dijalankan setelah dikonfirmasi di modal
export default function useConfirmAction({ title, doc, run, closeDoc }) {
  const [action, setAction] = useState(null);
  const cancel = useCallback(() => setAction(null), []);
  const closing = action === 'close';
  return {
    askSubmit: () => setAction('submit'),
    askClose: () => setAction('close'),
    modal: {
      isOpen: !!action,
      title: closing ? `Tutup ${title}` : `Ajukan ${title}`,
      message: closing
        ? `Dokumen ${doc?.DocumentNo} akan ditutup dan tidak bisa dibatalkan.`
        : `Perubahan akan disimpan, lalu dokumen ${doc?.DocumentNo} diajukan.`,
      confirmLabel: closing ? 'Tutup' : 'Ajukan',
      onCancel: cancel,
      onConfirm: () => { setAction(null); if (closing) closeDoc(); else run(true); },
    },
  };
}
