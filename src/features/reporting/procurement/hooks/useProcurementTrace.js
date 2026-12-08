import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchProcurementData } from "../api/procurementTraceApi";
import { buildTraceRows, summarize } from "../utils/buildTrace";
import { groupRows } from "../utils/groupRows";

const iso = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const defaultPeriod = () => {
  const to = new Date(), from = new Date();
  from.setDate(from.getDate() - 30);
  return { dateFrom: iso(from), dateTo: iso(to) };
};
// ---- Pengurutan ----
export const DEFAULT_SORT = { key: "req", dir: "desc" }; // default: Requisition, terbaru di atas
const OVERALL_RANK = { anomali: 0, terlambat: 1, berjalan: 2, selesai: 3 };

const docsOf = (r, key) => {
  switch (key) {
    case "req": return r.reqs || [];
    case "po":  return r.po ? [r.po] : [];
    case "gr":  return r.grs || [];
    case "inv": return r.invoices || [];
    case "pay": return r.payments || [];
    default:    return [];
  }
};

// Nilai urut satu baris untuk satu kolom. null = kosong (selalu di paling bawah).
// Sel berisi banyak dokumen: pakai dokumen paling awal (tanggal terkecil).
const sortValue = (r, key) => {
  if (key === "qc") return { t: OVERALL_RANK[r.overall] ?? 99, no: "" };
  const docs = docsOf(r, key);
  if (!docs.length) return null;
  let best = null;
  for (const d of docs) {
    const t = Date.parse(d.date);
    const cur = { t: Number.isNaN(t) ? 0 : t, no: String(d.no ?? "") };
    if (!best || cur.t < best.t) best = cur;
  }
  return best;
};

const cmpValue = (a, b) =>
  a.t - b.t || a.no.localeCompare(b.no, "id", { numeric: true });

const sortRows = (rows, { key, dir }) => {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((x, y) => {
    const a = sortValue(x, key), b = sortValue(y, key);
    if (!a && !b) return 0;
    if (!a) return 1;                 // kosong selalu di bawah
    if (!b) return -1;
    const c = cmpValue(a, b) * sign;
    if (c) return c;
    // tie-break: Requisition (arah default) supaya urutan stabil
    const ra = sortValue(x, "req"), rb = sortValue(y, "req");
    if (!ra || !rb) return ra ? -1 : rb ? 1 : 0;
    return cmpValue(ra, rb) * (DEFAULT_SORT.dir === "asc" ? 1 : -1);
  });
};
export default function useProcurementTrace() {
  const [period, setPeriod] = useState(defaultPeriod);
  const [ui, setUi] = useState({ search: "", vendor: "", overall: "", slaDays: 3, includeVoid: false });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState("");
  const [sort, setSortState] = useState(DEFAULT_SORT);
  const setSort = useCallback((key) => {
    setSortState((s) => (s.key === key
      ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
      : { key, dir: "asc" }));
  }, []);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      setData(await fetchProcurementData(period, setProgress));
    } catch (e) {
      setError(e?.message || "Gagal mengambil data procurement");
    } finally {
      setLoading(false); setProgress("");
    }
  }, [period]);

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const setFilter = useCallback((patch) => setUi((s) => ({ ...s, ...patch })), []);

  const allRows = useMemo(
    () => (data ? buildTraceRows(data, { slaDays: Number(ui.slaDays) || 0, includeVoid: ui.includeVoid }) : []),
    [data, ui.slaDays, ui.includeVoid]
  );
  const vendors = useMemo(() => [...new Set(allRows.map((r) => r.vendor).filter(Boolean))].sort(), [allRows]);
  const base = useMemo(() => {
    const q = ui.search.trim().toLowerCase();
    return allRows.filter((r) => (!q || r.searchText.includes(q)) && (!ui.vendor || r.vendor === ui.vendor));
  }, [allRows, ui.search, ui.vendor]);
  const summary = useMemo(() => summarize(base), [base]);
  //const rows = useMemo(() => (ui.overall ? base.filter((r) => r.overall === ui.overall) : base), [base, ui.overall]);
  const rows = useMemo(() => {
    const filtered = ui.overall ? base.filter((r) => r.overall === ui.overall) : base;
    return sortRows(filtered, sort);
  }, [base, ui.overall, sort]);
  const groups = useMemo(() => groupRows(rows), [rows]);
  return { period, setPeriod, ui, setFilter, load, loading, error, progress, rows, groups, summary, vendors, sort, setSort };
}
