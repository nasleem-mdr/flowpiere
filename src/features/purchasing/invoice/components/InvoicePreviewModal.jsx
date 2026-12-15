import React, { useCallback } from 'react';
import PdfPreviewModal from '@/shared/components/PdfPreviewModal';
import { getInvoicePDFBlobUrl } from '@/features/purchasing/invoice/utils/generateInvoicePDF';

// Preview Purchase Invoice: pembungkus tipis di atas PdfPreviewModal generik.
//   invoice : baris dari VendorInvoiceList (butuh _invoiceId dan DocumentNo)
//   orgInfo : dari useOrgInfo().orgInfo
const InvoicePreviewModal = ({ invoice, orgInfo, onClose }) => {
  const invoiceId = invoice?._invoiceId ?? invoice?.id;

  const loadPdf = useCallback(
    () => getInvoicePDFBlobUrl(invoiceId, invoice?.DocumentNo, orgInfo),
    [invoiceId, invoice?.DocumentNo, orgInfo]
  );

  return (
    <PdfPreviewModal
      title={`Preview Invoice${invoice?.DocumentNo ? ` — ${invoice.DocumentNo}` : ''}`}
      loadPdf={loadPdf}
      resetKey={invoiceId}
      onClose={onClose}
    />
  );
};

export default InvoicePreviewModal;
