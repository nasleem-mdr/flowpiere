import { useState, useEffect } from 'react';
import { idempiereApi } from '@/api/idempiereApi';
import { getLoginInfo } from '@/shared/hooks';
import { resolveDocTypeId, DOC_BASE_TYPE, IS_SO_TRX } from '@/utils/docTypeResolver';

export function useOutstandingInvoices(partnerId, isSOTrx) {
    const [invoices, setInvoices] = useState([]);
    const [loading, setLoading]   = useState(false);

    useEffect(() => {
        if (!partnerId) { setInvoices([]); return; }
        let cancelled = false;

        (async () => {
            setLoading(true);
            try {
                const filterStr = `C_BPartner_ID eq ${partnerId} and IsSOTrx eq ${isSOTrx} and DocStatus eq 'CO' and IsPaid eq false`;
                const res = await idempiereApi(
                    `/models/c_invoice?$filter=${filterStr}` +
                    `&$select=C_Invoice_ID,DocumentNo,POReference,Description,DateInvoiced,GrandTotal,C_Currency_ID,AD_Org_ID,AD_Client_ID` +
                    `&$orderby=DateInvoiced`
                );
                const candidates = Array.isArray(res.records) ? res.records : [];

                const withOpenAmt = await Promise.all(candidates.map(async (inv) => {
                    const invId = inv.id ?? inv.C_Invoice_ID;
                    let allocatedSum = 0;
                    try {
                        const a = await idempiereApi(`/models/c_allocationline?$filter=C_Invoice_ID eq ${invId}&$select=Amount`);
                        allocatedSum = (a.records || []).reduce((s, l) => s + parseFloat(l.Amount || 0), 0);
                    } catch { /* fallback: OpenAmt penuh */ }
                    const openAmt = Math.max(parseFloat(inv.GrandTotal || 0) - allocatedSum, 0);
                    return { ...inv, OpenAmt: openAmt };
                }));

                if (!cancelled) setInvoices(withOpenAmt.filter(i => i.OpenAmt > 0));
            } catch (err) {
                console.error('Gagal fetch invoice outstanding:', err?.message || err);
                if (!cancelled) setInvoices([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, [partnerId, isSOTrx]);

    return { invoices, loading };
}

// Daftar C_Charge untuk dropdown Potongan/Charge
export function useCharges(isReceipt) {
    const [charges, setCharges] = useState([]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { orgId } = getLoginInfo();

                // 1) Doc type payment yang akan dipakai (sama dengan yang dipakai usePayReceipt)
                const docTypeId = await resolveDocTypeId(
                    isReceipt ? DOC_BASE_TYPE.AR_RECEIPT : DOC_BASE_TYPE.AP_PAYMENT,
                    { orgId, isSOTrx: isReceipt ? IS_SO_TRX.SALES : IS_SO_TRX.PURCHASE }
                );

                // 2) Charge Type yang diizinkan untuk doc type itu (tab "Charge Type by Doc Type")
                const ctRes = await idempiereApi(
                    `/models/c_chargetype_doctype?$filter=C_DocType_ID eq ${docTypeId} and IsActive eq true` +
                    `&$select=C_ChargeType_ID`
                );
                const typeIds = [...new Set((ctRes.records || [])
                    .map(r => r.C_ChargeType_ID?.id ?? r.C_ChargeType_ID)
                    .filter(Boolean))];

                if (typeIds.length === 0) {
                    if (!cancelled) setCharges([]);
                    return;
                }

                // 3) Charge yang memakai Charge Type tersebut
                const typeFilter = typeIds.map(id => `C_ChargeType_ID eq ${id}`).join(' or ');
                const res = await idempiereApi(
                    `/models/c_charge?$filter=IsActive eq true and (${typeFilter})` +
                    `&$select=C_Charge_ID,Name,ChargeAmt&$orderby=Name`
                );
                if (!cancelled) {
                    setCharges((res.records || []).map(c => ({
                        id: c.id ?? c.C_Charge_ID, name: c.Name, amt: parseFloat(c.ChargeAmt || 0),
                    })));
                }
            } catch (err) {
                console.warn('Gagal load charge payment:', err);
                if (!cancelled) setCharges([]);
            }
        })();
        return () => { cancelled = true; };
    }, [isReceipt]);

    return charges;
}