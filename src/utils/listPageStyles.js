export const listPageStyles = {
    cardContainer: {
        padding: "12px",
        maxWidth: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
        backgroundColor: "#fff",
        borderRadius: "5px",
    },
    newBtn: {
        backgroundColor: "#1976d2",
        color: "#fff",
        border: "none",
        padding: "8px 12px",
        borderRadius: "6px",
        cursor: "pointer",
        fontWeight: "bold",
        fontSize: "13px",
        whiteSpace: "nowrap",
    },
    badge: {
        color: "#fff",
        padding: "3px 10px",
        borderRadius: "12px",
        fontSize: "11px",
        fontWeight: "bold",
    },
    editBtn: {
        color: "#fff",
        border: "none",
        padding: "6px 10px",
        borderRadius: "6px",
        fontWeight: "bold",
        fontSize: "11px",
        transition: "all 0.2s ease",
        whiteSpace: "nowrap",
    },
    // ── Aksi per baris ────────────────────────────────────────────────
    actionContainer: {
        display: "flex",
        rowGap: "4px",
        columnGap: "4px",
        alignItems: "center",
        flexWrap: "nowrap",
    },
    // Mobile (kartu): rata kanan, turun ke baris berikutnya kalau tidak muat.
    actionContainerMobile: {
        flexWrap: "wrap",
        justifyContent: "flex-end",
        rowGap: "6px",          // menimpa rowGap, tidak lagi bentrok dengan gap
    },

    // ── Filter tanggal ────────────────────────────────────────────────
    dateFilterRow: {
        display: "flex",
        rowGap: "12px",
        columnGap: "12px",
        flexWrap: "wrap",
        margin: "12px 0 16px",
        alignItems: "flex-end",
    },
    dateFilterRowMobile: {
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        rowGap: "10px",
        columnGap: "12px",
        alignItems: "end",
    },

    headerActions: {
        display: "flex",
        rowGap: "6px",
        columnGap: "6px",
        flexWrap: "wrap",
    },
    dateField: {
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        flex: "0 0 auto",
        width: "160px",
    },
    dateFieldMobile: {
        width: "100%",
        minWidth: 0,
    },
    dateLabel: {
        fontSize: "12px",
        fontWeight: "600",
        color: "#555",
    },
    dateInput: {
        padding: "8px 10px",
        borderRadius: "6px",
        border: "1px solid #ccc",
        fontSize: "13px",
        width: "100%",
        boxSizing: "border-box",
        minWidth: 0,
    },
    // Sebelumnya tidak ada, padahal dipakai di RequisitionList.
    dateFieldCheckbox: {
        display: "flex",
        alignItems: "center",
        paddingBottom: "8px",
    },
    dateFieldCheckboxMobile: {
        gridColumn: "1 / -1",
        paddingBottom: 0,
    },
    checkboxLabel: {
        display: "flex",
        alignItems: "center",
        gap: "6px",
        fontSize: "13px",
        color: "#333",
        cursor: "pointer",
    },

    headerActions: {
        display: "flex",
        gap: "6px",
        flexWrap: "wrap",
    },
    tableResponsiveContainer: {
        width: "100%",
        overflowX: "auto",
        WebkitOverflowScrolling: "touch",
    },
};