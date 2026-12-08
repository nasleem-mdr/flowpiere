import React from 'react';
import { COLOR, RADIUS } from '@/utils/styleTokens';

const RED = '#dc2626';

const RequisitionConfirmModal = ({
  isOpen,
  mode,                    // 'draft' | 'complete'
  description,
  onDescriptionChange,
  departments,
  departmentsLoading,
  departmentId,
  onDepartmentChange,
  attachCount,
  onOpenAttachment,
  isSubmitting,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  const descEmpty = !description?.trim();
  const deptEmpty = !departmentId;
  const canConfirm = !descEmpty && !deptEmpty && !isSubmitting;
  const isDraft = mode === 'draft';

  const fieldBorder = (invalid) => `1.5px solid ${invalid ? RED : COLOR.border}`;
  const labelStyle = (invalid) => ({
    display: 'block', fontSize: '12px', fontWeight: 600,
    color: invalid ? RED : COLOR.textMd, marginBottom: '4px',
  });

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1400, padding: '16px',
    }}>
      <div style={{
        background: COLOR.surface, borderRadius: RADIUS.xl, padding: '24px 20px',
        maxWidth: '440px', width: '100%', boxShadow: '0 8px 40px rgba(0,0,0,0.25)',
        maxHeight: '90vh', overflowY: 'auto',
      }}>
        <div style={{ fontSize: '17px', fontWeight: 700, color: COLOR.textDk, marginBottom: '4px' }}>
          {isDraft ? 'Simpan sebagai Draft?' : 'Complete & Kirim FPB?'}
        </div>
        <div style={{ fontSize: '13px', color: COLOR.textMd, marginBottom: '16px' }}>
          {isDraft
            ? 'Dokumen akan disimpan sebagai draft dan belum masuk workflow.'
            : 'Dokumen akan di-Complete dan diteruskan ke workflow pembelian.'}
        </div>

        {/* Department */}
        <div style={{ marginBottom: '14px' }}>
          <label style={labelStyle(deptEmpty)}>Department *</label>
          <select
            value={departmentId ?? ''}
            onChange={(e) => onDepartmentChange(e.target.value ? Number(e.target.value) : null)}
            disabled={departmentsLoading}
            style={{
              width: '100%', boxSizing: 'border-box', padding: '10px 12px',
              border: fieldBorder(deptEmpty), borderRadius: RADIUS.md,
              fontSize: '14px', color: COLOR.textDk, background: COLOR.bg, outline: 'none',
            }}
          >
            <option value="">{departmentsLoading ? 'Memuat...' : '— Pilih Department —'}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          {!departmentsLoading && departments.length === 0 && (
            <div style={{ color: RED, fontSize: '11px', marginTop: '3px' }}>
              Daftar department kosong atau tidak dapat diakses. Hubungi administrator.
            </div>
          )}
          {deptEmpty && departments.length > 0 && (
            <div style={{ color: RED, fontSize: '11px', marginTop: '3px' }}>Department wajib diisi.</div>
          )}
        </div>

        {/* Description */}
        <div style={{ marginBottom: '14px' }}>
          <label style={labelStyle(descEmpty)}>Description *</label>
          <textarea
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            rows={3}
            placeholder="Keperluan permintaan..."
            style={{
              width: '100%', boxSizing: 'border-box', padding: '10px 12px',
              border: fieldBorder(descEmpty), borderRadius: RADIUS.md,
              fontSize: '14px', color: COLOR.textDk, background: COLOR.bg,
              outline: 'none', resize: 'vertical', fontFamily: 'inherit',
            }}
          />
          {descEmpty && (
            <div style={{ color: RED, fontSize: '11px', marginTop: '3px' }}>Description wajib diisi.</div>
          )}
        </div>

        {/* Attachment (opsional, tidak mempengaruhi tombol Yes) */}
        <div style={{ marginBottom: '20px' }}>
          <label style={labelStyle(false)}>Lampiran (opsional)</label>
          <button
            type="button"
            onClick={onOpenAttachment}
            style={{
              width: '100%', padding: '10px 12px', textAlign: 'left',
              border: `1.5px dashed ${COLOR.border}`, borderRadius: RADIUS.md,
              background: COLOR.bg, color: COLOR.textDk, fontSize: '13px', cursor: 'pointer',
            }}
          >
            📎 {attachCount > 0 ? `${attachCount} lampiran — klik untuk ubah` : 'Tambah lampiran (gambar / PDF)'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={onCancel}
            disabled={isSubmitting}
            style={{
              flex: 1, padding: '12px', borderRadius: RADIUS.md, fontWeight: 600,
              fontSize: '14px', cursor: 'pointer', background: 'transparent',
              border: `1.5px solid ${COLOR.border}`, color: COLOR.textMd,
            }}
          >
            No
          </button>
          <button
            onClick={onConfirm}
            disabled={!canConfirm}
            style={{
              flex: 1, padding: '12px', borderRadius: RADIUS.md, fontWeight: 700,
              fontSize: '14px', border: 'none', color: '#fff',
              background: canConfirm ? COLOR.primary : '#9ca3af',
              cursor: canConfirm ? 'pointer' : 'not-allowed',
              opacity: canConfirm ? 1 : 0.7,
            }}
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  );
};

export default RequisitionConfirmModal;