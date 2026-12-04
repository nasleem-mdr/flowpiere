import React, { useCallback } from 'react';
import PdfPreviewModal from '@/shared/components/PdfPreviewModal';
import { getOrderPDFBlobUrl } from '@/features/purchasing/order/utils/generateOrderPDF';

// Preview PO: pembungkus tipis di atas PdfPreviewModal generik.
//   order   : baris dari PurchasingList (butuh _orderId dan DocumentNo)
//   orgInfo : dari useOrgInfo().orgInfo
const OrderPreviewModal = ({ order, orgInfo, onClose }) => {
  const orderId = order?._orderId ?? order?.id;

  const loadPdf = useCallback(
    () => getOrderPDFBlobUrl(orderId, order?.DocumentNo, orgInfo),
    [orderId, order?.DocumentNo, orgInfo]
  );

  return (
    <PdfPreviewModal
      title={`Preview PO${order?.DocumentNo ? ` — ${order.DocumentNo}` : ''}`}
      loadPdf={loadPdf}
      resetKey={orderId}
      onClose={onClose}
    />
  );
};

export default OrderPreviewModal;