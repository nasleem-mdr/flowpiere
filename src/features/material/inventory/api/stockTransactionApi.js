/** src/features/inventory/report/api/stockTransactionApi.js
 * Riwayat keluar/masuk barang dari M_Transaction (hanya dokumen yang sudah posting stok),
 * dilengkapi No. Dokumen + user pembuat dari header M_InOut / M_Inventory / M_Movement.
 */
import { idempiereApi } from "@/api/idempiereApi";

const PAGE_SIZE = 500;   // server bisa membatasi (mis. 100), paging tetap jalan
const MAX_PAGES = 500;
const CHUNK = 40;

export const fkId = (v) => v?.id ?? v;

export const fetchAllPages = async (path) => {
    const all = [];
    for (let i = 0; i < MAX_PAGES; i++) {
        const sep = path.includes("?") ? "&" : "?";
        const res = await idempiereApi(`${path}${sep}$top=${PAGE_SIZE}&$skip=${all.length}`);
        const recs = Array.isArray(res?.records) ? res.records : [];
        all.push(...recs);
        const total = res["row-count"];
        if (recs.length === 0 || (typeof total === "number" && all.length >= total)) return all;
    }
    throw new Error("Data terlalu banyak. Persempit rentang tanggal.");
};

const fetchByIds = async (model, column, ids, select) => {
    const unique = [...new Set(ids.filter((id) => id != null))];
    const map = new Map();
    for (let i = 0; i < unique.length; i += CHUNK) {
        const filter = unique.slice(i, i + CHUNK).map((id) => `${column} eq ${id}`).join(" or ");
        const recs = await fetchAllPages(`/models/${model}?$filter=${filter}&$select=${select}`);
        recs.forEach((r) => map.set(r.id, r));
    }
    return map;
};

// Cadangan bila query line M_Inventory gagal/kosong: ambil header beserta line-nya
const fetchInventoryExpanded = async (lines, headers) => {
    const docs = await fetchAllPages(`/models/m_inventory?$expand=M_InventoryLine`);
    docs.forEach((doc) => {
        headers.set(doc.id, doc);
        const key = Object.keys(doc).find((k) => k.toLowerCase() === "m_inventoryline");
        (doc[key] || []).forEach((l) => lines.set(l.id, { ...l, M_Inventory_ID: doc.id }));
    });
};

const SOURCES = [
    { key: "M_InOutLine_ID", line: "m_inoutline", parent: "M_InOut_ID", header: "m_inout",
      lineSelect: "M_InOut_ID", headerSelect: "DocumentNo,CreatedBy,DocStatus,C_BPartner_ID" },
    { key: "M_InventoryLine_ID", line: "m_inventoryline", parent: "M_Inventory_ID", header: "m_inventory",
      lineSelect: "M_Inventory_ID,QtyInternalUse,M_Charge_ID", headerSelect: "DocumentNo,CreatedBy,DocStatus" },
    { key: "M_MovementLine_ID", line: "m_movementline", parent: "M_Movement_ID", header: "m_movement",
      lineSelect: "M_Movement_ID", headerSelect: "DocumentNo,CreatedBy,DocStatus" },
];

const LABELS = {
    "V+": "Goods Receipt", "V-": "Retur ke Vendor",
    "C-": "Shipment Customer", "C+": "Retur dari Customer",
    "M+": "Transfer Masuk", "M-": "Transfer Keluar",
    "P+": "Hasil Produksi", "P-": "Pemakaian Produksi",
    "W+": "Work Order Masuk", "W-": "Work Order Keluar",
};

const enrich = async (records) => {
    const issues = [];
    const lookups = await Promise.all(SOURCES.map(async (s) => {
        let lines = new Map();
        let headers = new Map();
        const ids = records.map((r) => fkId(r[s.key])).filter((id) => id != null);
        let problem = null;
        try {
            lines = await fetchByIds(s.line, `${s.line}_ID`, ids, s.lineSelect);
            headers = await fetchByIds(s.header, `${s.header}_ID`,
                [...lines.values()].map((l) => fkId(l[s.parent])), s.headerSelect);
        } catch (err) {
            problem = err.message;
        }
        const isComplete = () => ids.every((id) => headers.has(fkId(lines.get(id)?.[s.parent])));
        if (s.header === "m_inventory" && !isComplete()) {
            try {
                await fetchInventoryExpanded(lines, headers);
            } catch (err) {
                problem = err.message;
            }
        }
        if (!isComplete()) issues.push(`${s.header}: ${problem || "sebagian data tidak dikembalikan server"}`);
        return { ...s, lines, headers };
    }));

    const rows = records.map((r) => {
        const source = lookups.find((s) => fkId(r[s.key]) != null);
        const line = source?.lines.get(fkId(r[source.key]));
        const header = line && source.headers.get(fkId(line[source.parent]));
        const type = fkId(r.MovementType);
        let process = LABELS[type] || type;
        if (type === "I+" || type === "I-") {
            process = Number(line?.QtyInternalUse) ? "Internal Use" : line ? "Stock Opname" : "Inventory";
        }
        const qty = Number(r.MovementQty) || 0;
        return {
            id: r.id,
            productId: fkId(r.M_Product_ID),
            productName: r.M_Product_ID?.identifier || "-",
            locatorId: fkId(r.M_Locator_ID),
            date: String(r.MovementDate || "").slice(0, 10),
            process,
            // Untuk customer tampilkan nama customer, selain itu user pembuat dokumen
            actor: (type?.startsWith("C") && header?.C_BPartner_ID?.identifier)
                || header?.CreatedBy?.identifier
                || r.CreatedBy?.identifier || "-", // cadangan: pembuat record stok
            qtyIn: qty > 0 ? qty : 0,
            qtyOut: qty < 0 ? -qty : 0,
            documentNo: header?.DocumentNo || "-",
            user: header?.CreatedBy?.identifier || "-",
            reversed: fkId(header?.DocStatus) === "RE",
            note: header?.C_BPartner_ID?.identifier || line?.M_Charge_ID?.identifier || "",
        };
    });
    return { rows, incomplete: issues.join("; ") };
};

const BASE = "/models/m_transaction";
const SELECT = "M_Product_ID,M_Locator_ID,MovementDate,MovementQty,MovementType," +
    "M_InOutLine_ID,M_InventoryLine_ID,M_MovementLine_ID,CreatedBy";

// Tanpa tanggal = seluruh riwayat; dengan tanggal (yyyy-MM-dd) = periode tersebut
export const fetchTransactions = async (from, to) => {
    const filter = from
        ? `$filter=MovementDate ge '${from}T00:00:00Z' and MovementDate le '${to}T23:59:59Z'&`
        : "";
    return enrich(await fetchAllPages(`${BASE}?${filter}$select=${SELECT}&$orderby=M_Transaction_ID`));
};