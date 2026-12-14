import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Dialog } from '@/shared/components';
import { useBankAccounts, getLoginInfo } from '@/shared/hooks';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { COLOR, RADIUS } from '@/utils/styleTokens';
import { formatCurrency } from '@/utils/currency';
import InvoiceSelectTable from '@/features/banking/payment/components/InvoiceSelectTable';
import PayReceiptModal from '@/features/banking/payment/components/PayReceiptModal';
import PaymentReceiptSuccessModal from '@/features/banking/payment/components/PaymentReceiptSuccessModal';
import { usePayReceipt, todayLocalISO } from '@/features/banking/payment/hooks/usePayReceipt';
import { useOutstandingInvoices, useCharges } from '@/features/banking/payment/hooks/useOutstandingInvoices';

const PartnerPaymentForm = ({ isReceipt }) => {
    const partnerLabel = isReceipt ? 'Customer' : 'Vendor';
    const accentColor  = isReceipt ? '#16a34a' : COLOR.primary;
    const title        = isReceipt ? '💰 Terima Pembayaran Customer' : '💸 Bayar ke Vendor';

    const [partnerQuery, setPartnerQuery] = useState('');
    const [partnerResults, setPartnerResults] = useState([]);
    const [partnerSearching, setPartnerSearching] = useState(false);
    const [selectedPartner, setSelectedPartner] = useState(null);
    const [documentNo, setDocumentNo] = useState('');
    // Invoice inline: { [C_Invoice_ID]: allocatedAmt } + baris charge
    const [checked, setChecked] = useState({});
    const [chargeRows, setChargeRows] = useState([]);

    const [payModalOpen, setPayModalOpen] = useState(false);
    const [successData, setSuccessData] = useState(null);
    const [successOpen, setSuccessOpen] = useState(false);

    const [selectedBankAccountId, setSelectedBankAccountId] = useState(null);
    const [tenderType, setTenderType] = useState('X');
    const [description, setDescription] = useState('');
    const [dateTrx, setDateTrx] = useState(todayLocalISO());

    const [dialog, setDialog] = useState({ isOpen: false, title: '', message: '' });
    const alert = (message, title = 'Perhatian') => setDialog({ isOpen: true, title, message });

    const { bankAccounts } = useBankAccounts();
    const { submit, isSubmitting } = usePayReceipt();
    const { invoices, loading: invoicesLoading } = useOutstandingInvoices(selectedPartner?.id, isReceipt);
    const charges = useCharges(isReceipt);
    // ── Cari partner (debounce) ─────────────────────────────────────────
    useEffect(() => {
        if (!partnerQuery.trim()) { setPartnerResults([]); return; }
        const timer = setTimeout(async () => {
            setPartnerSearching(true);
            try {
                const flagFilter = isReceipt ? 'IsCustomer eq true' : 'IsVendor eq true';
                const searchTerm = partnerQuery.trim().replace(/'/g, "''");
                const filterStr = `${flagFilter} and IsActive eq true and contains(toupper(Name),toupper('${searchTerm}'))`;
                const res = await idempiereApi(`/models/c_bpartner?$filter=${filterStr}&$select=C_BPartner_ID,Name&$top=15&$orderby=Name`);
                setPartnerResults(Array.isArray(res.records) ? res.records : []);
            } catch (err) {
                console.error('Gagal cari partner:', err?.message || err);
                setPartnerResults([]);
            } finally {
                setPartnerSearching(false);
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [partnerQuery, isReceipt]);

    const resetSelection = () => { setChecked({}); setChargeRows([]); };

    const handleSelectPartner = (p) => {
        setSelectedPartner({ id: fkId(p.id) ?? p.id ?? p.C_BPartner_ID, name: p.Name });
        setPartnerQuery('');
        setPartnerResults([]);
        resetSelection();
    };

    // Turunan dari checked → format yang sama seperti output InvoiceListModal lama
    const selectedInvoices = useMemo(() => invoices
        .filter(i => checked[String(i.id ?? i.C_Invoice_ID)] !== undefined)
        .map(i => {
            const id = i.id ?? i.C_Invoice_ID;
            return {
                C_Invoice_ID:  id,
                DocumentNo:    i.DocumentNo,
                POReference:   i.POReference,
                OpenAmt:       parseFloat(i.OpenAmt || 0),
                C_Currency_ID: i.C_Currency_ID?.id ?? i.C_Currency_ID,
                AD_Org_ID:     i.AD_Org_ID?.id ?? i.AD_Org_ID,
                AD_Client_ID:  i.AD_Client_ID?.id ?? i.AD_Client_ID,
                allocatedAmt:  checked[String(id)],
            };
        }), [invoices, checked]);

    const chargeList = useMemo(() => chargeRows
        .filter(r => r.chargeId && parseFloat(r.amount) > 0)
        .map(r => ({
            C_Charge_ID: Number(r.chargeId),
            name: charges.find(c => String(c.id) === String(r.chargeId))?.name,
            amount: parseFloat(r.amount),
        })), [chargeRows, charges]);

    const grossTotal  = selectedInvoices.reduce((s, i) => s + parseFloat(i.allocatedAmt || 0), 0);
    const chargeTotal = chargeList.reduce((s, c) => s + c.amount, 0);
    const netTotal    = grossTotal - chargeTotal;
    const canProceed  = selectedInvoices.length > 0 && grossTotal > 0 && netTotal > 0;

    const selectedBankAccountName = bankAccounts.find(ba => ba.id === selectedBankAccountId)?.name;

    const handleFinalSubmit = useCallback(async () => {
        try {
            const { orgId, clientId } = getLoginInfo();
            const first = selectedInvoices[0];

            const result = await submit({
                isReceipt,
                partner: selectedPartner,
                bankAccountId: selectedBankAccountId,
                bankAccountName: selectedBankAccountName,
                currencyId: first?.C_Currency_ID,
                orgId: first?.AD_Org_ID ?? orgId,
                clientId: first?.AD_Client_ID ?? clientId,
                invoices: selectedInvoices,
                charges: chargeList,
                tenderType,
                description,
                dateTrx,
                documentNo
            });

            setPayModalOpen(false);
            setSuccessData(result);
            setSuccessOpen(true);
            setPayModalOpen(false);
            setSuccessData(result);
            setSuccessOpen(true);

            // Payment sudah Complete, tapi alokasi charge gagal → beri tahu user
            if (result.chargeWarning) {
                alert(result.chargeWarning, 'Perhatian');
            }
            setSelectedPartner(null);
            resetSelection();
            setSelectedBankAccountId(null);
            setDescription('');
            setDocumentNo('');
        } catch (err) {
            alert(err.message, 'Gagal Memproses');
        }
    }, [isReceipt, selectedPartner, selectedBankAccountId, selectedBankAccountName,
        selectedInvoices, chargeList, tenderType, description, dateTrx, submit]);

    return (
        <div style={{
            flex: 1, minHeight: 0, background: COLOR.bg,
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
            <Dialog isOpen={dialog.isOpen} title={dialog.title} message={dialog.message}
                onClose={() => setDialog({ isOpen: false, title: '', message: '' })} />

            <PaymentReceiptSuccessModal isOpen={successOpen} data={successData}
                onClose={() => { setSuccessOpen(false); setSuccessData(null); }} />

            <PayReceiptModal
                isOpen={payModalOpen}
                onClose={() => setPayModalOpen(false)}
                isReceipt={isReceipt}
                partner={selectedPartner}
                invoices={selectedInvoices}
                charges={chargeList}
                netAmt={netTotal}
                bankAccounts={bankAccounts}
                selectedBankAccountId={selectedBankAccountId}
                onBankAccountChange={setSelectedBankAccountId}
                tenderType={tenderType}
                onTenderTypeChange={setTenderType}
                description={description}
                onDescriptionChange={setDescription}
                isSubmitting={isSubmitting}
                onConfirm={handleFinalSubmit}
            />

            {/* Header */}
            <div style={{ padding: '12px 18px', background: '#e5e7eb', borderBottom: `1px solid ${COLOR.border}` }}>
                <h2 style={{ margin: 0, fontSize: 15, color: COLOR.textDk }}>{title}</h2>

                <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap', marginTop: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: COLOR.textMd }}>
                        Tanggal
                        <input
                            id="dateTrx" type="date" value={dateTrx} required
                            onChange={(e) => setDateTrx(e.target.value)}
                            style={{
                                padding: '4px 8px', fontSize: 13, color: COLOR.textDk,
                                border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.sm, background: '#fff',
                            }}
                        />
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: COLOR.textMd }}>
                        No. Dokumen
                        <input
                            type="text" value={documentNo} maxLength={30}
                            onChange={(e) => setDocumentNo(e.target.value)}
                            placeholder="Kosongkan untuk nomor otomatis"
                            style={{
                                width: 260, padding: '4px 8px', fontSize: 13, color: COLOR.textDk,
                                border: `1px solid ${COLOR.border}`, borderRadius: RADIUS.sm, background: '#fff',
                            }}
                        />
                    </label>
                </div>
            </div>
            {/* Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px' }}>
                {!selectedPartner ? (
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 600, color: COLOR.textMd, display: 'block', marginBottom: 6 }}>
                            Cari {partnerLabel}
                        </label>
                        <input
                            type="text" value={partnerQuery} autoFocus
                            onChange={e => setPartnerQuery(e.target.value)}
                            placeholder={`Ketik nama ${partnerLabel.toLowerCase()}...`}
                            style={{
                                width: '100%', boxSizing: 'border-box', padding: '10px 12px',
                                border: `1.5px solid ${COLOR.border}`, borderRadius: RADIUS.md,
                                fontSize: 14, color: COLOR.textDk, outline: 'none',
                            }}
                        />
                        {partnerSearching && <div style={{ padding: '10px 0', fontSize: 12, color: COLOR.textLt }}>⏳ Mencari...</div>}
                        {partnerResults.map(p => (
                            <div key={p.id ?? p.C_BPartner_ID} onClick={() => handleSelectPartner(p)}
                                style={{ padding: '10px 12px', borderBottom: `1px solid ${COLOR.border}`, cursor: 'pointer', fontSize: 13, color: COLOR.textDk }}>
                                {p.Name}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div>
                        {/* Partner */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                            <div>
                                <div style={{ fontSize: 12, color: COLOR.textLt }}>{partnerLabel}</div>
                                <div style={{ fontSize: 15, fontWeight: 700, color: COLOR.textDk }}>{selectedPartner.name}</div>
                            </div>
                            <button
                                onClick={() => { setSelectedPartner(null); resetSelection(); }}
                                style={{ background: 'transparent', border: 'none', color: COLOR.primary, fontSize: 12, cursor: 'pointer', fontWeight: 600 }}
                            >Ganti</button>
                        </div>

                        {/* Invoice inline + Charge + Net */}
                        <InvoiceSelectTable
                            invoices={invoices}
                            loading={invoicesLoading}
                            checked={checked}
                            onChange={setChecked}
                            charges={charges}
                            chargeRows={chargeRows}
                            onChargeRowsChange={setChargeRows}
                        />

                        {selectedInvoices.length > 0 && (
                            <button
                                onClick={() => setPayModalOpen(true)}
                                disabled={!canProceed}
                                style={{
                                    width: '100%', marginTop: 16, padding: 14, borderRadius: RADIUS.md, border: 'none',
                                    background: canProceed ? accentColor : '#9ca3af', color: '#fff',
                                    fontWeight: 700, fontSize: 14, cursor: canProceed ? 'pointer' : 'not-allowed',
                                }}
                            >Lanjutkan ke Pembayaran · {formatCurrency(netTotal)}</button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PartnerPaymentForm;