import { Fragment, useState } from "react";
import { OVERALL_LABEL, STATUS_LABEL, DONE, fmtDate } from "../utils/buildTrace";
import useProcurementTrace from "../hooks/useProcurementTrace";
import useProcurementTraceExport from "../hooks/useProcurementTraceExport";
import DocDetailModal from "../components/DocDetailModal";
import "@/css/ProcurementTraceReport.css";

function DocChip({ d, onOpen, extra }) {
  return (
    <div className="ptr-chip">
      <button type="button" className={`ptr-doc st-${d.status}`} onClick={() => onOpen(d)} title={`Lihat detail ${d.no} (${d.status})`}>
        {d.no}
      </button>
      <span className="ptr-date">{fmtDate(d.date)}</span>
      {extra}
    </div>
  );
}

function Cell({ status, docs, note, age, late, onOpen, rowSpan, children }) {
  return (
    <td rowSpan={rowSpan} className={`ptr-cell s-${status}${late ? " late" : ""}`}>
      {children}
      {docs.map((d) => <DocChip key={`${d.type}${d.id}`} d={d} onOpen={onOpen} />)}
      <div className="ptr-state">
        <span className="ptr-badge">{STATUS_LABEL[status]}</span>
        {note && <span className="ptr-note">{note}</span>}
        {age != null && age > 0 && <span className="ptr-age">{age} hari</span>}
      </div>
    </td>
  );
}
function SortTh({ id, label, sort, onSort }) {
  const active = sort.key === id;
  return (
    <th aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className={`ptr-sort${active ? " active" : ""}`}
        onClick={() => onSort(id)}
        title={`Urutkan berdasarkan ${label}`}
      >
        {label}
        <span className="ptr-sort-ico" aria-hidden="true">
          {active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}
function ReqCell({ req, row, span, late, onOpen }) {
  if (!req) {
    return <Cell status="na" docs={[]} rowSpan={span} onOpen={onOpen}><span className="ptr-muted">—</span></Cell>;
  }
  const done = DONE.includes(req.status);
  return (
    <Cell
      status={done ? "done" : "draft"}
      docs={[]}
      age={done ? null : row.ages.req}
      late={!done && late}
      rowSpan={span}
      onOpen={onOpen}
    >
      <DocChip d={req} onOpen={onOpen}
        extra={<span className={`ptr-note${req.covered < req.total ? " warn" : ""}`}>
          [{req.covered}/{req.total} line]{req.poCount > 1 ? ` · ${req.poCount} PO` : ""}
        </span>} />
    </Cell>
  );
}
const CARDS = [["", "semua", "Semua"], ["selesai", "selesai", "Selesai"], ["berjalan", "berjalan", "Berjalan"], ["terlambat", "terlambat", "Terlambat"], ["anomali", "anomali", "Anomali"]];

export default function ProcurementTraceReport() {
  const t = useProcurementTrace();
  const { exportExcel, exportPDF } = useProcurementTraceExport();
  const [openDoc, setOpenDoc] = useState(null);
  //const { ui, setFilter, period, setPeriod } = t;
  const { ui, setFilter, period, setPeriod, sort, setSort } = t;
  return (
    <div className="ptr-page">
      <div className="ptr-container">
        <h1>Penelusuran Procurement</h1>
        <p className="ptr-muted">Penelusuran Dokumen.</p>

        <form className="ptr-filters" onSubmit={(e) => { e.preventDefault(); t.load(); }}>
          <label>Dari<input type="date" value={period.dateFrom} onChange={(e) => setPeriod({ ...period, dateFrom: e.target.value })} /></label>
          <label>Sampai<input type="date" value={period.dateTo} onChange={(e) => setPeriod({ ...period, dateTo: e.target.value })} /></label>
          <label>Cari nomor dokumen<input type="search" value={ui.search} onChange={(e) => setFilter({ search: e.target.value })} placeholder="mis. 003/PUR" /></label>
          <label>Vendor
            <select value={ui.vendor} onChange={(e) => setFilter({ vendor: e.target.value })}>
              <option value="">Semua vendor</option>
              {t.vendors.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label>Batas tunggu (hari)<input type="number" min="0" value={ui.slaDays} onChange={(e) => setFilter({ slaDays: e.target.value })} /></label>
          <label className="ptr-check"><input type="checkbox" checked={ui.includeVoid} onChange={(e) => setFilter({ includeVoid: e.target.checked })} />Sertakan dokumen void</label>
          <button type="submit" className="ptr-btn primary" disabled={t.loading}>{t.loading ? "Memuat…" : "Tampilkan"}</button>
          <button type="button" className="ptr-btn" disabled={!t.rows.length} onClick={() => exportExcel(t.rows, period)}>Excel</button>
          <button type="button" className="ptr-btn" disabled={!t.rows.length} onClick={() => exportPDF(t.rows, period)}>PDF</button>
        </form>

        {t.loading && <p className="ptr-muted">{t.progress || "Memuat…"}</p>}
        {t.error && <p className="ptr-error">{t.error}</p>}

        <div className="ptr-summary">
          {CARDS.map(([val, key, label]) => (
            <button key={key} type="button" className={`ptr-card c-${key}${ui.overall === val ? " active" : ""}`} onClick={() => setFilter({ overall: val })}>
              <strong>{t.summary[key] ?? 0}</strong><span>{label}</span>
            </button>
          ))}
        </div>

        <div className="ptr-scroll">
          <table className="ptr-table">
          <thead>
            <tr>
              <SortTh id="req" label="Requisition"       sort={sort} onSort={setSort} />
              <SortTh id="po"  label="Purchase Order"    sort={sort} onSort={setSort} />
              <SortTh id="gr"  label="Penerimaan Barang" sort={sort} onSort={setSort} />
              <SortTh id="inv" label="Invoice Vendor"    sort={sort} onSort={setSort} />
              <SortTh id="pay" label="Pembayaran"        sort={sort} onSort={setSort} />
              <SortTh id="qc"  label="Catatan QC"        sort={sort} onSort={setSort} />
            </tr>
          </thead>
          <tbody>
            {!t.loading && t.groups.length === 0 && (
              <tr><td colSpan={6} className="ptr-muted">Tidak ada dokumen pada periode dan filter ini.</td></tr>
            )}
            {t.groups.map((g, gi) => (
              <Fragment key={g.key}>
                {g.pairs.map((p, i) => {
                  const r = p.row;
                  const late = (s) => r.overdue.includes(s);
                  return (
                    <tr
                      key={`${r.key}-${p.req?.id ?? "x"}`}
                      className={`ov-${r.overall} grp-${gi % 2 ? "b" : "a"}${i === 0 ? " first" : " sub"}`}
                    >
                      {p.reqSpan && (
                        <ReqCell req={p.req} row={r} span={p.reqSpan.span} late={late("req")} onOpen={setOpenDoc} />
                      )}
                      {p.rowSpan && (
                        <>
                          <Cell status={r.stages.po} docs={r.po ? [r.po] : []} age={r.ages.po} late={late("po")}
                                rowSpan={p.rowSpan.span} onOpen={setOpenDoc}>
                            {r.vendor && <div className="ptr-vendor">{r.vendor}</div>}
                          </Cell>
                          <Cell status={r.stages.gr} docs={r.grs} note={r.notes.gr} age={r.ages.gr} late={late("gr")}
                                rowSpan={p.rowSpan.span} onOpen={setOpenDoc} />
                          <Cell status={r.stages.inv} docs={r.invoices} note={r.notes.inv} age={r.ages.inv} late={late("inv")}
                                rowSpan={p.rowSpan.span} onOpen={setOpenDoc} />
                          <Cell status={r.stages.pay} docs={r.payments} note={r.notes.pay} age={r.ages.pay} late={late("pay")}
                                rowSpan={p.rowSpan.span} onOpen={setOpenDoc} />
                          <td className="ptr-flags" rowSpan={p.rowSpan.span}>
                            <span className={`ptr-overall o-${r.overall}`}>{OVERALL_LABEL[r.overall]}</span>
                            <ul>{r.flags.map((f, k) => <li key={k} className={`f-${f.level}`}>{f.text}</li>)}</ul>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
          </table>
        </div>
        </div>
      {openDoc && <DocDetailModal doc={openDoc} onClose={() => setOpenDoc(null)} />}
    </div>
  );
}
