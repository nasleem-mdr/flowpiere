import React, { useCallback } from 'react';
import PdfPreviewModal from '@/shared/components/PdfPreviewModal';
import { getInternalUsePDFBlobUrl } from '@/features/material/internaluse/utils/generateInternalUsePDF';

// Preview Internal Use: pembungkus tipis di atas PdfPreviewModal generik.
//   internalUse : baris dari InternalUseList (butuh _internaluseId dan DocumentNo)
//   orgInfo     : dari useOrgInfo().orgInfo
const InternalUsePreviewModal = ({ internalUse, orgInfo, onClose }) => {
  const internalUseId = internalUse?._internaluseId ?? internalUse?.id;

  const loadPdf = useCallback(
    () => getInternalUsePDFBlobUrl(internalUseId, internalUse?.DocumentNo, orgInfo),
    [internalUseId, internalUse?.DocumentNo, orgInfo]
  );

  return (
    <PdfPreviewModal
      title={`Preview Internal Use${internalUse?.DocumentNo ? ` — ${internalUse.DocumentNo}` : ''}`}
      loadPdf={loadPdf}
      resetKey={internalUseId}
      onClose={onClose}
    />
  );
};

export default InternalUsePreviewModal;