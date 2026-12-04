import React, { useCallback } from 'react';
import PdfPreviewModal from '@/shared/components/PdfPreviewModal';
import { getGoodsReceiptPDFBlobUrl } from '@/features/material/receipt/utils/generateGoodsReceiptPDF';

// Preview Penerimaan Barang: pembungkus tipis di atas PdfPreviewModal generik.
//   goodsReceipt : baris dari GoodsReceiptList (butuh _goodsreceiptId dan DocumentNo)
//   orgInfo      : dari useOrgInfo().orgInfo
const GoodsReceiptPreviewModal = ({ goodsReceipt, orgInfo, onClose }) => {
  const goodsReceiptId = goodsReceipt?._goodsreceiptId ?? goodsReceipt?.id;

  const loadPdf = useCallback(
    () => getGoodsReceiptPDFBlobUrl(goodsReceiptId, goodsReceipt?.DocumentNo, orgInfo),
    [goodsReceiptId, goodsReceipt?.DocumentNo, orgInfo]
  );

  return (
    <PdfPreviewModal
      title={`Preview Penerimaan Barang${goodsReceipt?.DocumentNo ? ` — ${goodsReceipt.DocumentNo}` : ''}`}
      loadPdf={loadPdf}
      resetKey={goodsReceiptId}
      onClose={onClose}
    />
  );
};

export default GoodsReceiptPreviewModal;