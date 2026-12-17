import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    PageHeader,
    DataTable,
    WorkflowProgressButton,
} from "@/shared/components";

import {
    STATUS_FILTERS,
    StatusBadge,
    normalizeStatus,
    buildStatusCondition,
} from "@/utils/docStatus";

import { idempiereApi } from "@/api/idempiereApi";
import InvoicePreviewModal from "@/features/purchasing/invoice/components/InvoicePreviewModal";
import { useOrgInfo } from "@/shared/hooks/useOrgInfo";
import { PreviewIcon } from "@/shared/components/icon";

import DocActionButton from "@/shared/components/DocActionButton";
import { getAvailableActions } from "@/shared/docAction/docActionConfig";
import { listPageStyles as styles } from "@/utils/listPageStyles";
import { useIsMobile } from "@/shared/hooks/useIsMobile";
import "@/App.css";
/** ─────────────────────────────────────────────────────────────────────────────
 * VendorInvoiceList.jsx
 * Daftar Purchase Invoice (C_Invoice, IsSOTrx = false).
 * Konsep sama dengan PurchasingList.jsx:
 *  - Date From default awal bulan berjalan
 *  - Checkbox "Tampilkan Semua User"
 *  - Preview dokumen lewat modal (bukan download langsung)
 * ─────────────────────────────────────────────────────────────────────────────
 */

const VendorInvoiceList = () => {
    const pad2 = (n) => String(n).padStart(2, "0");
    const now = new Date();
    const todayStr        = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const firstOfMonthStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;

    const [invoices, setInvoices]             = useState([]);
    const [loading, setLoading]               = useState(false);
    const [search, setSearch]                 = useState("");
    const [offset, setOffset]                 = useState(0);
    const [totalRecords, setTotalRecords]     = useState(0);
    const [statusFilter, setStatusFilter]     = useState("ALL");
    const [totalAmountAll, setTotalAmountAll] = useState(null);
    const [previewInvoice, setPreviewInvoice] = useState(null);   // Invoice yang sedang di-preview
    const [startDate, setStartDate]           = useState(firstOfMonthStr);
    const [endDate, setEndDate]               = useState(todayStr);
    const [showAllOption, setShowAllOption]   = useState("N");
    const pageSize                            = 10;
    const navigate                            = useNavigate();
    const { orgInfo }                         = useOrgInfo();
    const isMobile = useIsMobile();
    // --- Pilihan baris untuk aksi massal Close/Void ---
    const [selected, setSelected] = useState(() => new Map());
    const toDocItem = (i) => ({ id: i._invoiceId, documentNo: i.DocumentNo, status: i._status });
    const toggleSelect = (i) =>
        setSelected((prev) => {
            const next = new Map(prev);
            if (next.has(i._invoiceId)) next.delete(i._invoiceId);
            else next.set(i._invoiceId, toDocItem(i));
            return next;
        });
    const handleDocActionDone = () => {
        setSelected(new Map());
        fetchInvoices();
        fetchTotalAmount();
    };

    const getStatusLabel = (status) => {
        const map = { DR: "Draft", IP: "In Progress", CO: "Completed", CL: "Closed", VO: "Voided", RE: "Reversed", NA: "Ditolak" };
        return map[status] || status;
    };

    const buildFilterClause = useCallback((loginUserId) => {
        const conditions = [
            `IsSOTrx eq false`,
            `Created ge ${startDate}T00:00:00Z`,
            `Created le ${endDate}T23:59:59Z`
        ];

        // CreatedBy hanya dipakai jika "Tampilkan Semua User" TIDAK dicentang
        if (showAllOption !== "Y" && loginUserId) {
            conditions.unshift(`CreatedBy eq ${loginUserId}`);
        }

        if (search) {
            conditions.push(`contains(tolower(DocumentNo),'${search.toLowerCase()}')`);
        }

        if (statusFilter && statusFilter !== "ALL") {
            conditions.push(`DocStatus eq '${statusFilter}'`);
        }
        const statusCond = buildStatusCondition(statusFilter);
        if (statusCond) conditions.push(statusCond);

        return conditions.join(" and ");
    }, [search, startDate, endDate, statusFilter, showAllOption]);

    const fetchInvoices = useCallback(async () => {
        const loginUserId = localStorage.getItem("AD_User_ID");
        if (!loginUserId) return;

        setLoading(true);
        try {
            const filterClause = buildFilterClause(loginUserId);
            const res = await idempiereApi(
                `/models/c_invoice` +
                `?$filter=${filterClause}` +
                `&$select=C_Invoice_ID,DocumentNo,DateInvoiced,C_BPartner_ID,GrandTotal,DocStatus,C_DocType_ID` +
                `&$orderby=DocumentNo desc` +
                `&$top=${pageSize}` +
                `&$skip=${offset}`
            );

            setInvoices(Array.isArray(res.records) ? res.records : []);
            setTotalRecords(res["row-count"] || res.totalRecords || 0);
        } catch (err) {
            console.error("Gagal fetch purchase invoices:", err.message);
        } finally {
            setLoading(false);
        }
    }, [offset, buildFilterClause]);

    // Total GrandTotal seluruh halaman — hanya dipicu saat filter berubah,
    // bukan saat ganti halaman.
    const fetchTotalAmount = useCallback(async () => {
        const loginUserId = localStorage.getItem("AD_User_ID");
        if (!loginUserId) return;

        setTotalAmountAll(null);
        try {
            const filterClause = buildFilterClause(loginUserId);
            const res = await idempiereApi(
                `/models/c_invoice` +
                `?$filter=${filterClause}` +
                `&$select=GrandTotal`
            );

            const records = Array.isArray(res.records) ? res.records : [];
            const total   = records.reduce((sum, r) => sum + parseFloat(r.GrandTotal || 0), 0);
            setTotalAmountAll(total);
        } catch (err) {
            console.error("Gagal fetch total grand total:", err.message);
            setTotalAmountAll(0);
        }
    }, [buildFilterClause]);

    useEffect(() => {
        fetchInvoices();
    }, [fetchInvoices]);

    useEffect(() => {
        fetchTotalAmount();
    }, [fetchTotalAmount]);

    const handleEdit = (invoice) => {
        // Gunakan _raw (data asli sebelum di-overwrite tableData) agar field
        // seperti C_BPartner_ID tetap berupa object {id, identifier}, bukan string.
        const raw = invoice._raw ?? invoice;
        let cleanInvoice;
        try {
            cleanInvoice = JSON.parse(JSON.stringify(raw));
        } catch {
            cleanInvoice = raw;
        }
        // ⚠️ VendorInvoiceContainer.jsx saat ini belum mengonsumsi state.editInvoice
        // (belum ada mode edit draft PI) — navigasi tetap disiapkan agar UI konsisten
        // dengan PurchasingList.jsx.
        navigate("/vendor-invoice", { state: { editInvoice: cleanInvoice } });
    };

    const fmtRp = (n) => `${Math.round(n || 0).toLocaleString("id-ID")}`;

    const totalAmountFormatted = totalAmountAll === null
        ? "Menghitung..."
        : fmtRp(totalAmountAll);

    const columns = [
        { key: "DocumentNo", label: "No. Dokumen" },
        { key: "DateInvoiced", label: "Tanggal" },
        { key: "C_BPartner_ID", label: "Vendor" },
        { key: "GrandTotal", label: "Total", align: "right" },
        { key: "DocStatus", label: "Status", align: "center" },
    ];

    const tableData = invoices.map((invoice) => {
        const invoiceId = invoice.id ?? invoice.C_Invoice_ID;
        const status    = normalizeStatus(invoice.DocStatus);

        return {
            ...invoice,
            _raw:       invoice,
            _invoiceId: invoiceId,
            _status:    status,
            DocumentNo: invoice.DocumentNo || `#${invoiceId}`,
            DateInvoiced: invoice.DateInvoiced
                ? new Date(invoice.DateInvoiced).toLocaleDateString("id-ID")
                : "-",
            "C_BPartner_ID": invoice.C_BPartner_ID?.identifier
                || invoice.C_BPartner_ID?.Name
                || "-",
            GrandTotal: fmtRp(invoice.GrandTotal),
            DocStatus: <StatusBadge status={status} />,
        };
    });

    const actionRenderer = (item) => {
        const isEditDisabled = !["DR", "NA"].includes(item._status);
        const editTitle = item._status === "NA"
            ? "Revisi & ajukan ulang untuk approval"
            : "Edit Dokumen";

        return (
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                <input
                    type="checkbox"
                    checked={selected.has(item._invoiceId)}
                    disabled={getAvailableActions("C_Invoice", item._status).length === 0}
                    onChange={() => toggleSelect(item)}
                    title="Pilih untuk aksi massal Close/Void"
                    style={{ width: "16px", height: "16px", cursor: "pointer" }}
                />
                <button
                    onClick={() => !isEditDisabled ? handleEdit(item) : null}
                    disabled={isEditDisabled}
                    style={{
                        ...styles.editBtn,
                        backgroundColor: !isEditDisabled ? (item._status === "NA" ? "#c62828" : "#f57c00") : "#ccc",
                        cursor:          !isEditDisabled ? "pointer"  : "not-allowed",
                        opacity:         !isEditDisabled ? 1          : 0.6,
                    }}
                    title={isEditDisabled ? `Status ${getStatusLabel(item._status)} tidak dapat diubah` : editTitle}
                >
                    {item._status === "NA" ? "🔁 Revisi" : "✏️ Edit"}
                </button>

                {/* Preview Invoice (modal) — bisa untuk semua status, termasuk Draft */}
                <button
                    onClick={() => setPreviewInvoice(item)}
                    style={{ ...styles.editBtn, backgroundColor: "#00897b", cursor: "pointer" }}
                    title="Preview dokumen Invoice"
                >
                    <PreviewIcon />
                    {!isMobile && <span>Preview</span>}
                </button>
                <WorkflowProgressButton
                    tableName="C_Invoice"
                    recordId={item._invoiceId}
                    docStatus={item._status}
                    targetStatus="CO"
                    buttonStyle={styles.editBtn}
                />
                <DocActionButton
                    tableName="C_Invoice"
                    items={[toDocItem(item)]}
                    onDone={handleDocActionDone}
                    style={{ ...styles.editBtn, backgroundColor: "#6d4c41" }}
                />
            </div>
        );
    };

    const handleStartDateChange = (val) => {
        setStartDate(val);
        setOffset(0);
    };

    const handleEndDateChange = (val) => {
        setEndDate(val);
        setOffset(0);
    };

    const handleFilterChange = (val) => {
        setStatusFilter(val);
        setOffset(0);
    };

    const handleShowAllChange = (checked) => {
        setShowAllOption(checked ? "Y" : "N");
        setOffset(0);
    };

    return (
        <div style={styles.cardContainer}>

            <PageHeader
                title="Purchasing Invoice"
                onSearch={(val) => { setSearch(val); setOffset(0); }}
                filters={STATUS_FILTERS}
                activeFilter={statusFilter}
                onFilterChange={handleFilterChange}
                extraAction={
                    <div style={styles.headerActions}>
                        <DocActionButton
                            tableName="C_Invoice"
                            items={[...selected.values()]}
                            label={`⛔ Close / Void (${selected.size})`}
                            onDone={handleDocActionDone}
                            style={{ ...styles.newBtn, backgroundColor: "#6d4c41" }}
                        />
                        <button
                            onClick={() => navigate("/vendor-invoice")}
                            style={styles.newBtn}
                        >
                            + New Transactions
                        </button>
                    </div>
                }
            />

            <div style={styles.dateFilterRow}>
                <div style={styles.dateField}>
                    <label style={styles.dateLabel}>Dari Tanggal</label>
                    <input
                        type="date"
                        value={startDate}
                        max={endDate}
                        onChange={(e) => handleStartDateChange(e.target.value)}
                        style={styles.dateInput}
                    />
                </div>

                <div style={styles.dateField}>
                    <label style={styles.dateLabel}>Sampai Tanggal</label>
                    <input
                        type="date"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => handleEndDateChange(e.target.value)}
                        style={styles.dateInput}
                    />
                </div>

                <div style={styles.dateFieldCheckbox}>
                    <label style={styles.checkboxLabel}>
                        <input
                            type="checkbox"
                            checked={showAllOption === "Y"}
                            onChange={(e) => handleShowAllChange(e.target.checked)}
                            style={{ width: "16px", height: "16px", cursor: "pointer" }}
                        />
                        Tampilkan Semua User
                    </label>
                </div>
            </div>

            {/* Container tabel responsif agar tidak terpotong di layar kecil */}
            <div style={styles.tableResponsiveContainer}>
                <DataTable
                    columns={columns}
                    data={tableData}
                    loading={loading}
                    offset={offset}
                    pageSize={pageSize}
                    totalRecords={totalRecords}
                    onPageChange={(newOffset) => setOffset(newOffset)}
                    renderActions={actionRenderer}
                    summaryRow={{ columnKey: "GrandTotal", value: totalAmountFormatted, label: "Total Semua" }}
                />
            </div>

            {previewInvoice && (
                <InvoicePreviewModal
                    invoice={previewInvoice}
                    orgInfo={orgInfo}
                    onClose={() => setPreviewInvoice(null)}
                />
            )}
        </div>
    );
};

export default VendorInvoiceList;
