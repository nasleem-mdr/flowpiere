// src/features/master/user/pages/UserManagement.jsx
import ErrorModal from "@/shared/components/ErrorModal";
import React, { useState, useEffect } from "react";
import { PageHeader } from "@/shared/components";
import ConfirmModal from "@/features/master/product/components/ConfirmModal";
import useUserManagement from "@/features/master/user/hooks/useUserManagement";
import UserTable from "@/features/master/user/components/UserTable";
import UserFormModal from "@/features/master/user/components/UserFormModal";
import userStyles from "@/features/master/user/components/userStyles";
import { listPageStyles as styles } from "@/utils/listPageStyles";
import { AddIcon } from "@/shared/components/icon";
import "@/App.css";

const NOTICE_COLORS = {
    success: { background: "#e8f5e9", borderColor: "#a5d6a7", icon: "✅" },
    warn:    { background: "#fff8e1", borderColor: "#ffe082", icon: "⚠️" },
    error:   { background: "#ffebee", borderColor: "#ef9a9a", icon: "❌" },
};

// Ukuran tombol header seragam — sama dengan RequisitionList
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

const UserManagement = () => {
    const um = useUserManagement();
    const notice = um.notice && NOTICE_COLORS[um.notice.type];

    // Deteksi layar mobile (lebar < 768px) — sama dengan RequisitionList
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

    const countLabel = um.search
        ? `${um.filteredUsers.length} dari ${um.users.length}`
        : um.users.length;

    return (
        <div style={styles.cardContainer}>
            {/* Header: judul + pencarian + tombol New (satu baris, seperti halaman List lain) */}
            <PageHeader
                title="Manajemen User"
                onSearch={um.setSearch}
                extraAction={
                    <div style={{ ...styles.headerActions, alignItems: "center" }}>
                        <button type="button" onClick={um.openCreate} style={headerBtn} title="Tambah user baru">
                            <AddIcon />
                            {!isMobile && <span>New</span>}
                        </button>
                    </div>
                }
            />

            {um.notice && (
                <div style={{ ...userStyles.noticeBox, background: notice.background, borderColor: notice.borderColor }}>
                    <span>{notice.icon} {um.notice.text}</span>
                    <button type="button" style={userStyles.noticeClose} onClick={um.dismissNotice} aria-label="Tutup">×</button>
                </div>
            )}

            {/* Daftar user (tampilan awal) */}
            <div style={{ fontSize: "13px", fontWeight: 600, color: "#546e7a", margin: "4px 2px 8px" }}>
                Daftar User ({countLabel})
            </div>
            <div style={styles.tableResponsiveContainer}>
                <UserTable
                    users={um.filteredUsers}
                    loading={um.usersLoading}
                    roleNameById={um.roleNameById}
                    userNameById={um.userNameById}
                    togglingId={um.togglingId}
                    loadingEditId={um.loadingEditId}
                    deleting={um.deleting}
                    isMobile={isMobile}
                    onEdit={um.openEdit}
                    onToggleActive={um.toggleActive}
                    onDelete={um.requestDelete}
                />
            </div>

            {/* Modal Buat Baru / Edit */}
            <UserFormModal
                modal={um.modal}
                roles={um.roles}
                supervisorOptions={um.supervisorOptions}
                rolesLoading={um.rolesLoading}
                saving={um.saving}
                error={um.formError}
                onChangeForm={um.setModalForm}
                onToggleRole={um.toggleRole}
                onSave={um.saveModal}
                onClose={um.closeModal}
                pwForm={um.pwForm}
                onChangePwForm={um.setPwForm}
                pwSaving={um.pwSaving}
                pwResult={um.pwResult}
                onSavePassword={um.savePassword}
            />

            <ErrorModal error={um.errorBox} onClose={um.clearError} />
            <ConfirmModal
                isOpen={um.confirm.isOpen}
                title="Hapus User"
                message={`Yakin ingin MENGHAPUS user "${um.confirm.user?.name}"?\n\nIni tidak bisa dibatalkan. Kalau user sudah punya riwayat transaksi, server akan menolak — gunakan Nonaktifkan sebagai alternatif.`}
                confirmLabel="Hapus Permanen"
                danger={true}
                onConfirm={um.confirmDelete}
                onCancel={um.cancelDelete}
            />
        </div>
    );
};

export default UserManagement;