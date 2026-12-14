import React, { useMemo } from 'react';
import { COLOR, RADIUS } from '@/utils/styleTokens';
import { formatCurrency } from '@/utils/currency';

const th = { padding: '8px 10px', fontSize: 12, fontWeight: 600, color: COLOR.textMd, textAlign: 'left', borderLeft: `1px solid ${COLOR.border}`, borderBottom: `1px solid ${COLOR.border}` };
const td = { padding: '8px 10px', fontSize: 13, color: COLOR.textDk, borderLeft: `1px solid ${COLOR.border}`, borderBottom: `1px solid #f1f5f9` };
const getId  = (i) => i.id ?? i.C_Invoice_ID;
const getCur = (i) => i.C_Currency_ID?.id ?? i.C_Currency_ID;

export default function InvoiceSelectTable({ invoices, loading, checked, onChange, charges = [], chargeRows, onChargeRowsChange }) {
    // ── Invoice ────────────────────────────────────────────────
    const lockedCurrencyId = useMemo(() => {
        const firstId = Object.keys(checked)[0];
        const inv = invoices.find(i => String(getId(i)) === firstId);
        return inv ? getCur(inv) : null;
    }, [checked, invoices]);

    const toggle = (inv) => {
        const id = String(getId(inv));
        const next = { ...checked };
        if (next[id] !== undefined) delete next[id]; else next[id] = parseFloat(inv.OpenAmt || 0);
        onChange(next);
    };
    const setAmt = (inv, v) => {
        const open = parseFloat(inv.OpenAmt || 0);
        let a = parseFloat(v);
        if (isNaN(a) || a < 0) a = 0;
        if (a > open) a = open;
        onChange({ ...checked, [String(getId(inv))]: a });
    };

    const total = Object.values(checked).reduce((s, v) => s + (v || 0), 0);

    // ── Charge ─────────────────────────────────────────────────
    const chargeTotal = chargeRows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
    const net = total - chargeTotal;

    const addCharge = () => onChargeRowsChange([...chargeRows, { key: Date.now(), chargeId: '', amount: 0 }]);
    const updCharge = (key, patch) => onChargeRowsChange(chargeRows.map(r => r.key === key ? { ...r, ...patch } : r));
    const delCharge = (key) => onChargeRowsChange(chargeRows.filter(r => r.key !== key));

    if (loading) return <div style={{ padding: 24, textAlign: 'center', color: COLOR.textLt }}>⏳ Memuat invoice...</div>;
    if (invoices.length === 0) return <div style={{ padding: 24, textAlign: 'center', color: COLOR.textLt }}>Tidak ada invoice outstanding untuk partner ini.</div>;

    return (
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {/* ===== Kiri: tabel invoice ===== */}
            <div style={{ flex: '2 1 520px', border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.md, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ background: '#f9fafb' }}>
                            <th style={{ ...th, borderLeft: 'none', width: 44, textAlign: 'center' }}>Pilih</th>
                            <th style={th}>Keterangan</th>
                            <th style={th}>Invoice</th>
                            <th style={th}>Reference</th>
                            <th style={{ ...th, textAlign: 'right', width: 130 }}>Nilai</th>
                        </tr>
                    </thead>
                    <tbody>
                        {invoices.map(inv => {
                            const id = String(getId(inv));
                            const isChecked = checked[id] !== undefined;
                            const locked = lockedCurrencyId !== null && getCur(inv) !== lockedCurrencyId && !isChecked;
                            return (
                                <tr key={id} style={{ opacity: locked ? 0.4 : 1 }}>
                                    <td style={{ ...td, borderLeft: 'none', textAlign: 'center' }}>
                                        <input type="checkbox" checked={isChecked} disabled={locked} onChange={() => toggle(inv)}
                                            title={locked ? 'Mata uang beda, tidak bisa digabung dalam 1 Payment' : undefined} />
                                    </td>
                                    <td style={td}>{inv.Description || '—'}</td>
                                    <td style={td}>{inv.DocumentNo}</td>
                                    <td style={td}>{inv.POReference || '—'}</td>
                                    <td style={{ ...td, textAlign: 'right' }}>
                                        {isChecked ? (
                                            <input type="number" min="0" max={inv.OpenAmt} value={checked[id]}
                                                onChange={e => setAmt(inv, e.target.value)}
                                                style={{ width: 110, padding: '4px 6px', textAlign: 'right', border: `1.5px solid ${COLOR.border}`, borderRadius: RADIUS.sm, fontSize: 13 }} />
                                        ) : formatCurrency(inv.OpenAmt)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr style={{ background: '#f3f4f6', fontWeight: 700 }}>
                            <td colSpan={4} style={{ ...td, borderLeft: 'none', textAlign: 'center' }}>Total</td>
                            <td style={{ ...td, textAlign: 'right' }}>{formatCurrency(total)}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>

            {/* ===== Kanan: Potongan/Charge + Net ===== */}
            <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.md }}>
                    <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 600, color: COLOR.textMd, borderBottom: `1px solid ${COLOR.border}` }}>
                        Potongan/Charge
                    </div>
                    {chargeRows.map(r => (
                        <div key={r.key} style={{ display: 'flex', gap: 6, padding: '6px 8px', borderBottom: '1px solid #f1f5f9', alignItems: 'center' }}>
                            <select value={r.chargeId}
                                onChange={e => updCharge(r.key, { chargeId: e.target.value })}
                                style={{ flex: 1, minWidth: 0, padding: '5px 6px', fontSize: 13, border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.sm }}>
                                <option value="">Pilih charge…</option>
                                {charges.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <input type="number" min="0" value={r.amount}
                                onChange={e => updCharge(r.key, { amount: e.target.value })}
                                style={{ width: 100, padding: '5px 6px', textAlign: 'right', fontSize: 13, border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.sm }} />
                            <button type="button" onClick={() => delCharge(r.key)} aria-label="Hapus charge"
                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#dc2626' }}>✕</button>
                        </div>
                    ))}
                    <button type="button" onClick={addCharge}
                        style={{ width: '100%', padding: '8px 10px', border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontSize: 13, color: COLOR.primary }}>
                        + Add Charge
                    </button>
                </div>

                <div style={{ border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.md, display: 'flex', justifyContent: 'space-between', padding: '10px 12px', fontWeight: 700 }}>
                    <span>Net</span>
                    <span style={{ color: net < 0 ? '#dc2626' : COLOR.textDk }}>{formatCurrency(net)}</span>
                </div>
            </div>
        </div>
    );
}