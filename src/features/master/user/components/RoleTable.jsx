// src/features/master/user/components/RoleTable.jsx
// Daftar role memakai DataTable bersama (konsep sama dengan UserTable / RequisitionList):
// di desktop berupa tabel, di mobile otomatis menjadi kartu (label + nilai) dengan tombol
// aksi di bagian bawah. Tombol aksi per baris hanya ikon di mobile.
import React, { useState, useEffect } from "react";
import { DataTable } from "@/shared/components";
import { listPageStyles as listStyles } from "@/utils/listPageStyles";
import { USER_LEVEL_OPTIONS } from "../hooks/roleConstants";
import styles from "./roleStyles";
import {
    PrintIcon, NewDocIcon, SpinnerIcon, VoidIcon,
    EditIcon, RevisiIcon, PreviewIcon,
} from "@/shared/components/icon";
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
    { key: "UserLevel",   label: "User Level" },
    { key: "nOrg",        label: "Org",    align: "center" },
    { key: "nWindow",     label: "Window", align: "center" },
    { key: "nForm",       label: "Form",   align: "center" },
    { key: "StatusBadge", label: "Status", align: "center" },
];

// Teks panjang tanpa spasi tidak boleh memaksa kartu melebar melebihi layar
// (membuat tombol aksi "ngumpet" di sisi kanan).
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

const RoleTable = ({
    roles, loading, togglingId, loadingEditId, deleting,
    isMobile: isMobileProp,
    onEdit, onToggleActive, onDelete,
}) => {
    // Deteksi mobile (< 768px). Bila halaman induk meneruskan `isMobile`, itu yang dipakai;
    // kalau tidak, RoleTable mendeteksinya sendiri sehingga halaman induk tak perlu diubah.
    const [winMobile, setWinMobile] = useState(window.innerWidth < 768);
    useEffect(() => {
        const handleResize = () => setWinMobile(window.innerWidth < 768);
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);
    const isMobile = isMobileProp ?? winMobile;

    // Paging sisi klien (daftar role sudah dimuat semua)
    const [offset, setOffset] = useState(0);
    // Kembali ke halaman pertama saat jumlah hasil berubah (mis. saat mencari)
    useEffect(() => { setOffset(0); }, [roles.length]);

    if (loading) return <p style={{ color: "#777" }}>Memuat...</p>;
    if (roles.length === 0) return <p style={{ color: "#777" }}>Belum ada role aktif.</p>;

    const tableData = roles.slice(offset, offset + PAGE_SIZE).map((r) => ({
        ...r,
        name: <span style={wrapText(isMobile)}>{r.name}</span>,
        UserLevel: (
            <span style={styles.lvlBadge}>
                {USER_LEVEL_OPTIONS.find((o) => o.value === r.userLevel)?.label || r.userLevel}
            </span>
        ),
        StatusBadge: <StatusBadge active={r.isActive} />,
    }));

    const actionRenderer = (r) => {
        const editing  = loadingEditId === r.id;
        const toggling = togglingId === r.id;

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
                    onClick={() => onEdit(r)}
                    disabled={editing}
                    title="Edit role"
                    style={{ ...base, ...uniformBtn(isMobile ? BTN_W_MOBILE : BTN_W_EDIT), ...stateStyle(editing, "#f57c00") }}
                >
                    <span>{editing ? "⏳" : "✏️"}</span>
                    {!isMobile && <span>Edit</span>}
                </button>

                {/* Aktifkan / Nonaktifkan */}
                <button
                    onClick={() => onToggleActive(r)}
                    disabled={toggling}
                    title={r.isActive ? "Nonaktifkan role" : "Aktifkan role"}
                    style={{
                        ...base,
                        ...uniformBtn(isMobile ? BTN_W_MOBILE : BTN_W_TOGGLE),
                        ...stateStyle(toggling, r.isActive ? "#c62828" : "#2e7d32"),
                    }}
                >
                    <span>{toggling ? "⏳" : r.isActive ? "🚫" : "✅"}</span>
                    {!isMobile && <span>{r.isActive ? "Nonaktifkan" : "Aktifkan"}</span>}
                </button>

                {/* Hapus permanen */}
                <button
                    onClick={() => onDelete(r)}
                    disabled={deleting}
                    title="Hapus role"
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
            totalRecords={roles.length}
            onPageChange={(newOffset) => setOffset(newOffset)}
            renderActions={actionRenderer}
        />
    );
};

export default RoleTable;