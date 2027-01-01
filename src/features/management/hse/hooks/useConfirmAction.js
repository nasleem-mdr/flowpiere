import { useCallback, useState } from 'react';

// Ajukan, Revisi, dan Tutup baru dijalankan setelah dikonfirmasi di modal
export default function useConfirmAction({ title, doc, run, closeDoc, reviseDoc }) {
  const [action, setAction] = useState(null);
  const cancel = useCallback(() => setAction(null), []);
  const texts = {
    submit: ['Ajukan', `Perubahan akan disimpan, lalu dokumen ${doc?.DocumentNo} diajukan.`],
    revise: ['Revisi', `Revisi Draft akan dibuat dari dokumen ${doc?.DocumentNo}.`],
    close: ['Tutup', `Dokumen ${doc?.DocumentNo} akan ditutup dan tidak bisa dibatalkan.`],
  };
  const [label, message] = texts[action] || [];
  return {
    askSubmit: () => setAction('submit'),
    askClose: () => setAction('close'),
    askRevise: () => setAction('revise'),
    modal: {
      isOpen: !!action,
      title: `${label} ${title}`,
      message,
      confirmLabel: label,
      onCancel: cancel,
      onConfirm: () => {
        setAction(null);
        if (action === 'close') closeDoc();
        else if (action === 'revise') reviseDoc();
        else run(true);
      },
    },
  };
}
