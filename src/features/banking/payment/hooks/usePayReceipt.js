/**  ─────────────────────────────────────────────────────────────────────────────
* usePayReceipt.js
* Beda dari usePOSPaymentSubmit / useAPPaymentSubmit (yang SELALU 1 Payment
* untuk 1 Invoice, auto-allocate via C_Invoice_ID di header): hook ini untuk
* skenario "Bayar Piutang/Utang" — 1 Payment bisa melunasi/mencicil BANYAK
* invoice sekaligus, dengan opsi potongan/charge (mis. PPh 23).
*
* Alur (CONFIRMED WORKING untuk langkah 1-3 — lihat catatan di idempiere-integration-patterns):
*   1. Buat C_Payment (Draft, TANPA C_Invoice_ID di header), PayAmt = NET
*      (total invoice dikurangi charge).
*   2. Insert C_PaymentAllocate — 1 baris per invoice, SELAGI Payment masih
*      Draft. Field wajib: C_Payment_ID, C_Invoice_ID, Amount, DAN InvoiceAmt
*      (harus sama dengan Amount — server menolak dengan
*      "Invoice Amt(0.0) <> Totals(X)" kalau InvoiceAmt tidak diisi).
*      Jumlah Amount semua baris = PayAmt (Net). Potongan charge dikurangkan
*      dari invoice secara FIFO (invoice paling awal dulu).
*   3. Complete Payment (doc-action: CO) — iDempiere baca C_PaymentAllocate
*      dan OTOMATIS generate C_AllocationHdr + C_AllocationLine sendiri.
*   4. (Jika ada charge) Buat C_AllocationHdr manual: baris invoice sebesar
*      bagian potongan (+), baris charge (C_Charge_ID) sebesar total charge (-),
*      lalu Complete. Hasil akhir jurnal, contoh invoice 6.400.000, PPh 2%:
*        Account Payable (D) 6.400.000
*            Bank / Bank in Transit (K)  6.272.000
*            Utang PPh 23 (akun charge) (K) 128.000
*      ⚠ Tanda Amount baris charge (-) BELUM DIUJI — cek Fact_Acct; kalau akun
*      charge tercatat di Debit, tukar tandanya.
* ─────────────────────────────────────────────────────────────────────────────
*/

import { useState } from 'react';
import { idempiereApi } from '@/api/idempiereApi';
import {
    resolveDocTypeId,
    DOC_BASE_TYPE,
    IS_SO_TRX,
} from '@/utils/docTypeResolver';

// Format YYYY-MM-DD berdasarkan zona waktu lokal (bukan UTC)
export const todayLocalISO = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Hindari error floating point saat membagi potongan antar invoice
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function usePayReceipt() {
    const [isSubmitting, setIsSubmitting] = useState(false);

    /**
     * @param {object} params
     * @param {boolean} params.isReceipt - true = AR Receipt (dari Customer), false = AP Payment (ke Vendor)
     * @param {{ id: number, name: string }} params.partner
     * @param {number} params.bankAccountId
     * @param {string} [params.bankAccountName]
     * @param {number} params.currencyId - HARUS sama untuk semua invoice yang dipilih
     * @param {number} params.orgId
     * @param {number} params.clientId
     * @param {Array<{ C_Invoice_ID: number, DocumentNo?: string, allocatedAmt: number }>} params.invoices
     * @param {Array<{ C_Charge_ID: number, name?: string, amount: number }>} [params.charges] - potongan/charge (nominal positif)
     * @param {string} [params.tenderType] - default 'X' (Cash)
     * @param {string} [params.description]
     * @param {string} [params.dateTrx] - Tanggal pembayaran (YYYY-MM-DD), default hari ini
     */
    const submit = async ({
        isReceipt,
        partner,
        bankAccountId,
        bankAccountName,
        currencyId,
        orgId,
        clientId,
        invoices,
        charges = [],
        tenderType = 'X',
        description = '',
        dateTrx,
        documentNo = '', 
    }) => {
        const validInvoices = (invoices || []).filter(inv => parseFloat(inv.allocatedAmt || 0) > 0);
        const validCharges  = (charges || []).filter(c => c.C_Charge_ID && parseFloat(c.amount || 0) > 0)
            .map(c => ({ ...c, amount: round2(c.amount) }));

        if (validInvoices.length === 0) {
            throw new Error('Pilih minimal 1 invoice dengan nominal bayar lebih dari 0.');
        }
        if (!partner?.id) throw new Error('Partner belum dipilih.');
        if (!bankAccountId) throw new Error('Bank/Cash Account belum dipilih.');
        if (!currencyId) throw new Error('Currency tidak terdeteksi dari invoice yang dipilih.');
        if (dateTrx && !/^\d{4}-\d{2}-\d{2}$/.test(dateTrx)) {
            throw new Error('Format tanggal pembayaran tidak valid.');
        }
        const manualDocNo = (documentNo || '').trim();
        if (manualDocNo.length > 30) {
            throw new Error('Nomor dokumen maksimal 30 karakter.');
        }
        
        const grossAmt  = round2(validInvoices.reduce((s, i) => s + parseFloat(i.allocatedAmt || 0), 0));
        const chargeAmt = round2(validCharges.reduce((s, c) => s + c.amount, 0));
        const netAmt    = round2(grossAmt - chargeAmt);

        if (chargeAmt > grossAmt) throw new Error('Total potongan/charge melebihi total invoice.');
        if (netAmt <= 0) throw new Error('Net pembayaran harus lebih dari 0.');

        // Bagi potongan ke invoice secara FIFO (urutan invoices = urutan DateInvoiced)
        let remainingCharge = chargeAmt;
        const allocations = validInvoices.map(inv => {
            const gross = round2(inv.allocatedAmt);
            const cut   = round2(Math.min(gross, remainingCharge));
            remainingCharge = round2(remainingCharge - cut);
            return { ...inv, gross, chargeShare: cut, payAmt: round2(gross - cut) };
        });

        setIsSubmitting(true);
        try {
            const docTypeId = await resolveDocTypeId(
                isReceipt ? DOC_BASE_TYPE.AR_RECEIPT : DOC_BASE_TYPE.AP_PAYMENT,
                { orgId, isSOTrx: isReceipt ? IS_SO_TRX.SALES : IS_SO_TRX.PURCHASE }
            );
            if (manualDocNo) {
                const safeNo = manualDocNo.replace(/'/g, "''");
                const dupRes = await idempiereApi(
                    `/models/c_payment?$filter=DocumentNo eq '${safeNo}' and C_DocType_ID eq ${docTypeId}` +
                    `&$select=C_Payment_ID&$top=1`
                );
                if (Array.isArray(dupRes?.records) && dupRes.records.length > 0) {
                    throw new Error(`Nomor dokumen "${manualDocNo}" sudah dipakai.`);
                }
            }
            const paymentDate = dateTrx || todayLocalISO();

            // ── 1) C_Payment header (Draft) — SENGAJA tanpa C_Invoice_ID ────
            const paymentPayload = {
                AD_Client_ID:     { id: clientId },
                AD_Org_ID:        { id: orgId },
                C_DocType_ID:     { id: docTypeId },
                C_BankAccount_ID: { id: bankAccountId },
                C_BPartner_ID:    { id: partner.id },
                C_Currency_ID:    { id: currencyId },
                PayAmt:           netAmt,
                TenderType:       tenderType,
                DateTrx:          paymentDate,
                DateAcct:         paymentDate,
                IsReceipt:        isReceipt,
                Description:      description || `Alokasi ${validInvoices.length} invoice — ${partner.name || ''}`,
                ...(manualDocNo && { DocumentNo: manualDocNo }),
            };

            const paymentRes = await idempiereApi('/models/c_payment', {
                method: 'POST',
                body: JSON.stringify(paymentPayload),
            });
            const paymentId = paymentRes.id || paymentRes.C_Payment_ID;
            if (!paymentId) throw new Error('Gagal membuat C_Payment.');

            // ── 2) C_PaymentAllocate — 1 baris per invoice, SELAGI Payment
            // masih Draft. Invoice yang seluruhnya tertutup potongan (payAmt = 0)
            // tidak dibuatkan baris; ia dilunasi lewat allocation charge di langkah 4.
            // JANGAN bikin C_AllocationHdr/Line manual untuk bagian pembayaran —
            // itu di-generate iDempiere sendiri saat Complete di bawah.
            for (const inv of allocations.filter(a => a.payAmt > 0)) {
                await idempiereApi('/models/c_paymentallocate', {
                    method: 'POST',
                    body: JSON.stringify({
                        AD_Client_ID: { id: clientId },
                        AD_Org_ID:    { id: orgId },
                        C_Payment_ID: { id: paymentId },
                        C_Invoice_ID: { id: inv.C_Invoice_ID },
                        Amount:       inv.payAmt,
                        InvoiceAmt:   inv.payAmt, // wajib sama dengan Amount, lihat catatan di atas
                    }),
                });
            }

            // ── 3) Complete Payment — iDempiere baca C_PaymentAllocate &
            // auto-generate C_AllocationHdr + C_AllocationLine sendiri.
            const completedPayment = await idempiereApi(`/models/c_payment/${paymentId}`, {
                method: 'PUT',
                body: JSON.stringify({ 'doc-action': 'CO' }),
            });

            // ── 4) Allocation charge (potongan) — payment SUDAH Complete di titik
            // ini, jadi kegagalan di sini tidak boleh melempar error: kembalikan
            // peringatan agar user bisa menyelesaikannya manual di window Allocation.
            let chargeWarning = null;
            const chargedInvoices = allocations.filter(a => a.chargeShare > 0);

            if (validCharges.length > 0 && chargedInvoices.length > 0) {
                try {
                    const hdr = await idempiereApi('/models/c_allocationhdr', {
                        method: 'POST',
                        body: JSON.stringify({
                            AD_Client_ID:  { id: clientId },
                            AD_Org_ID:     { id: orgId },
                            C_Currency_ID: { id: currencyId },
                            DateTrx:       paymentDate,
                            DateAcct:      paymentDate,
                            Description:   `Potongan/charge pembayaran ${completedPayment.DocumentNo || paymentId}`,
                        }),
                    });
                    const hdrId = hdr.id ?? hdr.C_AllocationHdr_ID;
                    if (!hdrId) throw new Error('Gagal membuat C_AllocationHdr.');

                    // Sisi invoice: bagian potongan yang dikurangkan ke tiap invoice (+)
                    for (const inv of chargedInvoices) {
                        await idempiereApi('/models/c_allocationline', {
                            method: 'POST',
                            body: JSON.stringify({
                                AD_Client_ID:       { id: clientId },
                                AD_Org_ID:          { id: orgId },
                                C_AllocationHdr_ID: { id: hdrId },
                                C_BPartner_ID:      { id: partner.id },
                                C_Invoice_ID:       { id: inv.C_Invoice_ID },
                                Amount:             -inv.chargeShare,
                            }),
                        });
                    }

                    // Sisi charge: tiap charge (PPh 23 dst.) (-)
                    for (const c of validCharges) {
                        await idempiereApi('/models/c_allocationline', {
                            method: 'POST',
                            body: JSON.stringify({
                                AD_Client_ID:       { id: clientId },
                                AD_Org_ID:          { id: orgId },
                                C_AllocationHdr_ID: { id: hdrId },
                                C_BPartner_ID:      { id: partner.id },
                                C_Charge_ID:        { id: c.C_Charge_ID },
                                Amount:             -c.amount,
                            }),
                        });
                    }

                    await idempiereApi(`/models/c_allocationhdr/${hdrId}`, {
                        method: 'PUT',
                        body: JSON.stringify({ 'doc-action': 'CO' }),
                    });
                } catch (chargeErr) {
                    console.error('[usePayReceipt] alokasi charge gagal:', chargeErr);
                    chargeWarning =
                        `Payment ${completedPayment.DocumentNo || paymentId} sudah selesai, ` +
                        `tetapi alokasi potongan/charge gagal (${chargeErr?.message || 'error tidak diketahui'}). ` +
                        `Selesaikan manual di window Allocation.`;
                }
            }

            return {
                paymentId,
                paymentDocumentNo: completedPayment.DocumentNo,
                isReceipt,
                partnerName: partner.name,
                bankAccountName,
                tenderType,
                dateTrx: paymentDate,
                grossAmt,
                chargeAmt,
                netAmt,
                totalAmt: netAmt, // kompatibilitas dengan modal sukses lama
                charges: validCharges.map(c => ({ name: c.name, amount: c.amount })),
                invoices: allocations.map(a => ({
                    documentNo: a.DocumentNo,
                    allocatedAmt: a.gross,
                })),
                invoiceCount: allocations.length,
                chargeWarning,
            };
        } finally {
            setIsSubmitting(false);
        }
    };

    return { submit, isSubmitting };
}