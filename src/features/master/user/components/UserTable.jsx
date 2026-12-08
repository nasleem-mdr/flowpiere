// src/features/master/user/components/UserTable.jsx
// Daftar user memakai DataTable bersama (sama seperti RequisitionList): di desktop berupa
// tabel, di mobile otomatis menjadi kartu (label + nilai) dengan tombol aksi di bagian bawah.
// Tombol aksi per baris hanya ikon di mobile.
import React, { useState, useEffect } from "react";
import { DataTable } from "@/shared/components";
import { listPageStyles as listStyles } from "@/utils/listPageStyles";
import styles from "./userStyles";

const PAGE_SIZE = 10;

// Ukuran tombol seragam, ubah di sini kalau perlu menyesuaikan
const BTN_W_MOBILE = 38;      // mobile: hanya ikon
const BTN_W_EDIT = 84;        // desktop
const BTN_W_TOGGLE = 124;     // desktop (teks "Nonaktifkan")
const BTN_W_DELETE = 44;      // desktop (ikon saja)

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

const columns = [
    { key: "name",        label: "Name" },
    { key: "email",       label: "Username / Email" },
    { key: "roles",       label: "Role" },
    { key: "supervisor",  label: "Supervisor" },
    { key: "StatusBadge", label: "Status", align: "center" },
];

// Teks panjang tanpa spasi (mis. email) tidak boleh memaksa kartu melebar melebihi layar —
// itulah yang membuat tombol aksi "ngumpet" di sisi kanan. `overflowWrap: anywhere`
// membuat teks boleh dipecah di mana saja, sehingga kartu tetap muat di lebar layar.
const wrapText = (isMobile) => ({
    display: "inline-block",
    maxWidth: "100%",
    minWidth: 0,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    textAlign: isMobile ? "right" : "left",
});

const StatusBadge = ({ active }) => (
    <span style={{
        display: "inline-block", padding: "2px 10px", borderRadius: "10px",
        fontSize: "12px", fontWeight: 600,
        background: active ? "#e8f5e9" : "#eceff1",
        color: active ? "#2e7d32" : "#546e7a",
    }}>
        {active ? "Aktif" : "Nonaktif"}
    </span>
);

const UserTable = ({
    users, loading, roleNameById, userNameById,
    togglingId, loadingEditId, deleting,
    isMobile = false,
    onEdit, onToggleActive, onDelete,
}) => {
    // Paging sisi klien (daftar user sudah dimuat semua oleh useUserManagement)
    const [offset, setOffset] = useState(0);
    // Kembali ke halaman pertama saat jumlah hasil berubah (mis. saat mencari)
    useEffect(() => { setOffset(0); }, [users.length]);

    if (loading) return <p style={{ color: "#777" }}>Memuat...</p>;
    if (users.length === 0) return <p style={{ color: "#777" }}>Belum ada user aktif.</p>;

    const tableData = users.slice(offset, offset + PAGE_SIZE).map((u) => ({
        ...u,
        name:  <span style={wrapText(isMobile)}>{u.name}</span>,
        email: <span style={wrapText(isMobile)}>{u.email}</span>,
        // Badge role dibungkus flex-wrap: banyak role / nama role panjang turun ke baris berikutnya
        roles: u.roleIds.length === 0
            ? <span style={{ color: "#999" }}>— tanpa role —</span>
            : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 4px", justifyContent: isMobile ? "flex-end" : "flex-start" }}>
                    {u.roleIds.map((rid) => (
                        <span key={rid} style={{ ...styles.roleBadge, margin: 0 }}>{roleNameById.get(rid) || `Role #${rid}`}</span>
                    ))}
                </div>
            ),
        supervisor: (
            <span style={wrapText(isMobile)}>
                {u.supervisorId
                    ? (userNameById.get(u.supervisorId) || <span style={{ color: "#999" }}>User #{u.supervisorId}</span>)
                    : <span style={{ color: "#999" }}>—</span>}
            </span>
        ),
        StatusBadge: <StatusBadge active={u.isActive} />,
    }));

    const actionRenderer = (u) => {
        const editing  = loadingEditId === u.id;
        const toggling = togglingId === u.id;

        const base = {
            ...listStyles.editBtn,
            ...(isMobile && { fontSize: "14px" }),
        };
        const stateStyle = (disabled, color) => ({
            backgroundColor: disabled ? "#ccc" : color,
            cursor: disabled ? "not-allowed" : "pointer",
            opacity: disabled ? 0.6 : 1,
        });

        return (
            <div style={{ ...listStyles.actionContainer, alignItems: "center", flexWrap: "wrap", maxWidth: "100%" }}>
                {/* Edit */}
                <button
                    onClick={() => onEdit(u)}
                    disabled={editing}
                    title="Edit user"
                    style={{ ...base, ...uniformBtn(isMobile ? BTN_W_MOBILE : BTN_W_EDIT), ...stateStyle(editing, "#f57c00") }}
                >
                    <span>{editing ? "⏳" : "✏️"}</span>
                    {!isMobile && <span>Edit</span>}
                </button>

                {/* Aktifkan / Nonaktifkan */}
                <button
                    onClick={() => onToggleActive(u)}
                    disabled={toggling}
                    title={u.isActive ? "Nonaktifkan user" : "Aktifkan user"}
                    style={{
                        ...base,
                        ...uniformBtn(isMobile ? BTN_W_MOBILE : BTN_W_TOGGLE),
                        ...stateStyle(toggling, u.isActive ? "#c62828" : "#2e7d32"),
                    }}
                >
                    <span>{toggling ? "⏳" : u.isActive ? "🚫" : "✅"}</span>
                    {!isMobile && <span>{u.isActive ? "Nonaktifkan" : "Aktifkan"}</span>}
                </button>

                {/* Hapus permanen */}
                <button
                    onClick={() => onDelete(u)}
                    disabled={deleting}
                    title="Hapus user"
                    style={{ ...base, ...uniformBtn(isMobile ? BTN_W_MOBILE : BTN_W_DELETE), ...stateStyle(deleting, "#6d4c41") }}
                >
                    🗑️
                </button>
            </div>
        );
    };

    return (
        <DataTable
            columns={columns}
            data={tableData}
            loading={loading}
            offset={offset}
            pageSize={PAGE_SIZE}
            totalRecords={users.length}
            onPageChange={(newOffset) => setOffset(newOffset)}
            renderActions={actionRenderer}
        />
    );
};

export default UserTable;