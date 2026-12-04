import React, { useCallback } from 'react';
import PdfPreviewModal from '@/shared/components/PdfPreviewModal';
import { getRequisitionPDFBlobUrl } from '@/features/requisition/utils/generateRequisitionPDF';

// Preview FPB/Requisition: pembungkus tipis di atas PdfPreviewModal generik.
//   requisition : baris dari RequisitionList (butuh _requisitionId dan DocumentNo)
//   orgInfo     : dari useOrgInfo().orgInfo
const RequisitionPreviewModal = ({ requisition, orgInfo, onClose }) => {
  const requisitionId = requisition?._requisitionId ?? requisition?.id;

  const loadPdf = useCallback(
    () => getRequisitionPDFBlobUrl(requisitionId, requisition?.DocumentNo, orgInfo),
    [requisitionId, requisition?.DocumentNo, orgInfo]
  );

  return (
    <PdfPreviewModal
      title={`Preview FPB${requisition?.DocumentNo ? ` — ${requisition.DocumentNo}` : ''}`}
      loadPdf={loadPdf}
      resetKey={requisitionId}
      onClose={onClose}
    />
  );
};

export default RequisitionPreviewModal;