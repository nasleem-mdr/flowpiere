// src/features/master/user/pages/RoleManagement.jsx
import ErrorModal from "@/shared/components/ErrorModal";
import React, { useState, useEffect } from "react";
import { PageHeader } from "@/shared/components";
import ConfirmModal from "@/features/master/product/components/ConfirmModal";
import useRoleManagement from "@/features/master/user/hooks/useRoleManagement";
import RoleTable from "@/features/master/user/components/RoleTable";
import RoleFormModal from "@/features/master/user/components/RoleFormModal";
import roleStyles from "@/features/master/user/components/roleStyles";
import { listPageStyles as styles } from "@/utils/listPageStyles";
import { AddIcon } from "@/shared/components/icon";
import "@/App.css";

const NOTICE_COLORS = {
    success: { background: "#e8f5e9", borderColor: "#a5d6a7", icon: "✅" },
    warn:    { background: "#fff8e1", borderColor: "#ffe082", icon: "⚠️" },
    error:   { background: "#ffebee", borderColor: "#ef9a9a", icon: "❌" },
};

// Ukuran tombol header seragam — sama dengan RequisitionList / UserManagement
const HEADER_BTN_W = 132;      // desktop

const uniformBtn = (width, height = 30) => ({
    boxSizing: "border-box",
    width,
    minWidth: width,
    height,
    padding: "0 8px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    flexShrink: 0,
    whiteSpace: "nowrap",
    lineHeight: 1,
});

const RoleManagement = () => {
    const rm = useRoleManagement();
    const notice = rm.notice && NOTICE_COLORS[rm.notice.type];

    // Deteksi layar mobile (lebar < 768px) — sama dengan RequisitionList / UserManagement
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    // Mobile: tombol header ringkas (ikon saja); desktop: lebar seragam
    const headerBtn = isMobile
        ? { ...styles.newBtn, ...uniformBtn("auto", 32), minWidth: 44, padding: "0 10px" }
        : { ...styles.newBtn, ...uniformBtn(HEADER_BTN_W, 32) };

    return (
        <div style={styles.cardContainer}>
            {/* Header: judul + tombol New (satu baris, seperti halaman List lain) */}
            <PageHeader
                title="Manajemen Role"
                extraAction={
                    <div style={{ ...styles.headerActions, alignItems: "center" }}>
                        <button type="button" onClick={rm.openCreate} style={headerBtn} title="Tambah role baru">
                            <AddIcon />
                            {!isMobile && <span>New</span>}
                        </button>
                    </div>
                }
            />

            {rm.notice && (
                <div style={{ ...roleStyles.noticeBox, background: notice.background, borderColor: notice.borderColor }}>
                    <span>{notice.icon} {rm.notice.text}</span>
                    <button type="button" style={roleStyles.noticeClose} onClick={rm.dismissNotice} aria-label="Tutup">×</button>
                </div>
            )}

            {/* Daftar role (tampilan awal) */}
            <div style={{ fontSize: "13px", fontWeight: 600, color: "#546e7a", margin: "4px 2px 8px" }}>
                Daftar Role Aktif ({rm.roles.length})
            </div>
            <div style={styles.tableResponsiveContainer}>
                <RoleTable
                    roles={rm.roles}
                    loading={rm.rolesLoading}
                    togglingId={rm.togglingId}
                    loadingEditId={rm.loadingEditId}
                    deleting={rm.deleting}
                    isMobile={isMobile}
                    onEdit={rm.openEdit}
                    onToggleActive={rm.toggleActive}
                    onDelete={rm.requestDelete}
                />
            </div>

            {/* Modal Buat Baru / Edit */}
            <RoleFormModal
                modal={rm.modal}
                refs={rm.refs}
                loadingRefs={rm.loadingRefs}
                saving={rm.saving}
                error={rm.formError}
                onChangeForm={rm.setModalForm}
                onToggle={rm.toggleAccess}
                onSave={rm.saveModal}
                onClose={rm.closeModal}
            />

            <ErrorModal error={rm.errorBox} onClose={rm.clearError} />
            <ConfirmModal
                isOpen={rm.confirm.isOpen}
                title="Hapus Role"
                message={`Yakin ingin MENGHAPUS role "${rm.confirm.role?.name}"?\n\nRecord akses (org/window/form) ikut terhapus. Kalau role masih dipakai user, server akan menolak — gunakan Nonaktifkan sebagai alternatif.`}
                confirmLabel="Hapus Permanen"
                danger={true}
                onConfirm={rm.confirmDelete}
                onCancel={rm.cancelDelete}
            />
        </div>
    );
};

export default RoleManagement;