import { useState, useEffect, useCallback } from "react";
import { idempiereApi } from "@/api/idempiereApi";

// ── helper kecil (sama polanya dengan useWorkflowProgress) ────────────────────
const idOf  = (v) => (v && typeof v === "object" ? v.id : v);
const toNum = (v) => (v === null || v === undefined || v === "" ? null : Number(idOf(v)));
const chunk = (arr, n) => {
    const out = [];
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
};
const orClause = (field, ids) => ids.map((i) => `${field} eq ${i}`).join(" or ");
const uniq = (arr) => [...new Set(arr.filter((x) => x !== null && x !== undefined))];

// Nama tabel yang ditampilkan. Tabel lain otomatis pakai AD_Table.Name.
const TABLE_LABELS = {
    M_Requisition: "Requisition",
    C_Order: "Order",
    M_InOut: "Shipment / Receipt",
    C_Invoice: "Invoice",
    C_Payment: "Payment",
};

const MAX_ACTIVITY = 500;

async function fetchPending({ userId, scope }) {
    // 1) Activity yang masih menunggu keputusan (Suspended & belum diproses)
    const aRes = await idempiereApi(
        `/models/ad_wf_activity` +
        `?$filter=Processed eq false and WFState eq 'OS'` +
        `&$select=AD_WF_Activity_ID,AD_WF_Process_ID,AD_WF_Node_ID,AD_Table_ID,Record_ID,Created,Updated` +
        `&$orderby=AD_WF_Activity_ID desc&$top=${MAX_ACTIVITY}`
    );
    const activities = (aRes.records || []).filter((a) => a.Record_ID && a.AD_Table_ID);
    if (!activities.length) return [];

    // 2) Nama node & nama tabel
    const nodeIds  = uniq(activities.map((a) => toNum(a.AD_WF_Node_ID)));
    const tableIds = uniq(activities.map((a) => toNum(a.AD_Table_ID)));

    const [nodeChunks, tableRes] = await Promise.all([
        Promise.all(
            chunk(nodeIds, 40).map((ids) =>
                idempiereApi(
                    `/models/ad_wf_node?$filter=${orClause("AD_WF_Node_ID", ids)}&$select=AD_WF_Node_ID,Name`
                ).then((r) => r.records || [])
            )
        ),
        idempiereApi(
            `/models/ad_table?$filter=${orClause("AD_Table_ID", tableIds)}&$select=AD_Table_ID,TableName,Name`
        ),
    ]);

    const nodeName = new Map(nodeChunks.flat().map((n) => [Number(n.id ?? n.AD_WF_Node_ID), n.Name]));
    const tableInfo = new Map(
        (tableRes.records || []).map((t) => [Number(t.id ?? t.AD_Table_ID), { tableName: t.TableName, name: t.Name }])
    );

    // 3) Ambil dokumennya per tabel → DocumentNo + filter pembuat dokumen
    const byTable = new Map(); // tableId -> [recordId]
    activities.forEach((a) => {
        const tid = toNum(a.AD_Table_ID);
        if (!byTable.has(tid)) byTable.set(tid, []);
        byTable.get(tid).push(toNum(a.Record_ID));
    });

    const docMap = new Map(); // `${tableId}:${recordId}` -> { documentNo }
    await Promise.all(
        [...byTable.entries()].map(async ([tid, recIds]) => {
            const tName = tableInfo.get(tid)?.tableName;
            if (!tName) return;
            const keyCol = `${tName}_ID`;
            const mineFilter = scope === "mine" ? ` and CreatedBy eq ${userId}` : "";
            const results = await Promise.all(
                chunk(uniq(recIds), 40).map((ids) =>
                    idempiereApi(
                        `/models/${tName.toLowerCase()}` +
                        `?$filter=(${orClause(keyCol, ids)})${mineFilter}` +
                        `&$select=${keyCol},DocumentNo`
                    )
                        .then((r) => r.records || [])
                        .catch(() => []) // tabel tanpa DocumentNo / tanpa akses → dilewati
                )
            );
            results.flat().forEach((d) => {
                docMap.set(`${tid}:${Number(d.id ?? d[keyCol])}`, { documentNo: d.DocumentNo });
            });
        })
    );

    // 4) Susun baris; satu dokumen cukup satu baris (activity terbaru)
    const seen = new Set();
    const rows = [];
    activities.forEach((a) => {
        const tid = toNum(a.AD_Table_ID);
        const rid = toNum(a.Record_ID);
        const key = `${tid}:${rid}`;
        const doc = docMap.get(key);
        if (!doc || seen.has(key)) return; // bukan dokumen milik user (mode "mine") → buang
        seen.add(key);

        const tInfo = tableInfo.get(tid);
        const node  = nodeName.get(toNum(a.AD_WF_Node_ID)) || "-";
        rows.push({
            id: a.id ?? a.AD_WF_Activity_ID,
            tableId: tid,
            tableName: tInfo?.tableName,
            recordId: rid,
            documentNo: doc.documentNo || String(rid),
            tableLabel: TABLE_LABELS[tInfo?.tableName] || tInfo?.name || tInfo?.tableName || "-",
            node,
            status: `Menunggu ${node}`,
            since: a.Created,
        });
    });
    return rows;
}

/**
 * @param {number}  userId  AD_User_ID user yang login (dari useLoginInfo)
 * @param {"mine"|"all"} scope  "mine" = hanya dokumen yang dibuat userId, "all" = semua user
 * @param {boolean} enabled
 * @param {number}  pollMs   interval refresh otomatis (0 = mati)
 */
export function usePendingApprovals({ userId, scope = "mine", enabled = true, pollMs = 0 }) {
    const [state, setState] = useState({ loading: false, error: null, rows: [] });

    const load = useCallback(async () => {
        if (scope === "mine" && !userId) return;
        setState((s) => ({ ...s, loading: true, error: null }));
        try {
            const rows = await fetchPending({ userId, scope });
            setState({ loading: false, error: null, rows });
        } catch (err) {
            console.error("Gagal fetch pending approval:", err.message);
            setState({ loading: false, error: err.message, rows: [] });
        }
    }, [userId, scope]);

    useEffect(() => {
        if (!enabled) return undefined;
        load();
        if (!pollMs) return undefined;
        const t = setInterval(load, pollMs);
        return () => clearInterval(t);
    }, [enabled, load, pollMs]);

    return { ...state, reload: load };
}
