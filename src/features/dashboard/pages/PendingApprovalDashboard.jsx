import { useState } from "react";
import { usePendingApprovals } from "../hooks/usePendingApprovals";
import "@/css/PendingApprovalDashboard.css";

/**
 * Dashboard dokumen yang masih menunggu approval.
 *
 * Props:
 *  - userId      : AD_User_ID user login
 *  - canViewAll  : true → tampil pilihan "Semua user"
 *  - onRowClick  : (row) => void — opsional
 */
export default function PendingApprovalDashboard({ userId, canViewAll = false, onRowClick }) {
    const [scope, setScope] = useState("mine");
    const { rows, loading, error, reload } = usePendingApprovals({
        userId,
        scope: canViewAll ? scope : "mine",
        pollMs: 60000,
    });

    return (
        <section className="pad-card">
            <div className="pad-head">
                <div>
                    <h2 className="pad-title">Menunggu Approval</h2>
                    <p className="pad-sub">{loading ? "Memuat…" : `${rows.length} dokumen`}</p>
                </div>

                <div className="pad-actions">
                    {canViewAll && (
                        <div className="pad-seg">
                            {[
                                ["mine", "Dokumen saya"],
                                ["all", "Semua user"],
                            ].map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    className={scope === key ? "active" : ""}
                                    onClick={() => setScope(key)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                    <button type="button" className="pad-btn" onClick={reload} disabled={loading}>
                        Muat ulang
                    </button>
                </div>
            </div>

            {error && <p className="pad-error">Gagal memuat data: {error}</p>}

            <div className="pad-scroll">
                <table className="pad-table">
                    <thead>
                        <tr>
                            <th>No Dokumen</th>
                            <th>Table</th>
                            <th>Node</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => (
                            <tr
                                key={r.id}
                                className={onRowClick ? "clickable" : ""}
                                onClick={onRowClick ? () => onRowClick(r) : undefined}
                            >
                                <td>{r.documentNo}</td>
                                <td>{r.tableLabel}</td>
                                <td>{r.node}</td>
                                <td>{r.status}</td>
                            </tr>
                        ))}

                        {!loading && !error && rows.length === 0 && (
                            <tr>
                                <td colSpan={4} className="pad-empty">
                                    Tidak ada dokumen yang menunggu approval.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
