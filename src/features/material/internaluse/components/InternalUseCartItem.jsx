/** Padanan POCartItem.jsx untuk Internal Use — badge-nya Charge (bukan
* vendor), ada info locator sumber stok (read-only), dan UomSelector untuk
* entry qty dalam UOM yang familiar bagi user (M_InventoryLine tidak punya
* C_UOM_ID, jadi konversi ke UOM dasar dilakukan di frontend — lihat
* useUomConversion.jsx).
*
* Qty dalam UOM dasar (buat dibandingkan ke QtyOnHand yang juga UOM dasar).
* ⚠️ WAJIB pakai toBaseQty() (bukan `item.Qty * multiplyRate` manual) —
* MultiplyRate mentah dari C_UOM_Conversion punya aturan pembagian khusus
* saat nilainya < 1 (mis. Rim = 0.002 -> base qty = qty / 0.002 = qty*500,
* BUKAN qty * 0.002). Lihat komentar "RUMUS SAKTI DIBALIK" di
* useUomConversion.jsx — sebelumnya di sini pakai perkalian langsung,
* itu sebabnya 1 Rim tampil sebagai "0.002 Lembar" alih-alih "500 Lembar".
*/ 

import React from 'react';
import { useUomConversion } from '@/shared/hooks/useUomConversion';
import { 
  QtyStepper, 
  UomSelector, 
} from '@/shared/components';
import { 
  COLOR, 
  RADIUS, 
} from '@/utils/styleTokens';

const InternalUseCartItem = ({
  item, onRemove, onQtyChange, onChargeClick, onUomChange,
  onCostCenterClick, onCostCenterClear, onDescriptionChange,
}) => {
  const hasCharge = !!item.C_Charge_ID;
  const hasCostCenter = !!item.C_CostCenter_ID;
  const { toBaseQty } = useUomConversion();
  
  const qtyInBaseUom = toBaseQty(item.Qty, item.selectedUom);
  const overStock = item.QtyOnHand != null && qtyInBaseUom > item.QtyOnHand;

  return (
    <div style={{
      background: '#f7f9ff', border: `1px solid ${COLOR.border}`,
      borderRadius: RADIUS.md, padding: '10px', marginBottom: '8px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontWeight: 600, fontSize: '13px', color: COLOR.textDk,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{item.Name}</div>
          <div style={{ fontSize: '11px', color: COLOR.textLt }}>
            📍 {item.LocatorName || '-'}
            {item.QtyOnHand != null && (
              <span> · stok {item.QtyOnHand} {item.uomOptions?.[0]?.Name || item.UomName}</span>
            )}
          </div>
        </div>
        <button
          onClick={() => onRemove(item.M_Product_ID)}
          style={{
            background: COLOR.dangerLt, border: 'none', cursor: 'pointer',
            color: COLOR.danger, fontSize: '13px', padding: '5px 8px',
            borderRadius: RADIUS.sm, flexShrink: 0, lineHeight: 1, height: 'fit-content',
          }}
        >✕</button>
      </div>

      <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          onClick={() => onChargeClick(item)}
          style={{
            background: hasCharge ? COLOR.vendorBg : COLOR.dangerLt,
            color: hasCharge ? COLOR.vendor : COLOR.danger,
            border: 'none', borderRadius: RADIUS.sm, padding: '5px 9px',
            fontSize: '11px', fontWeight: 700, cursor: 'pointer',
            maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
        >
          🏷️ {hasCharge ? item.ChargeName : 'Pilih Charge'}
        </button>

        {/* Cost Center — OPSIONAL (tidak ikut validasi submit) */}
        {onCostCenterClick && (
          <div style={{ display: 'inline-flex', alignItems: 'center', maxWidth: '190px' }}>
            <button
              onClick={() => onCostCenterClick(item)}
              title="Alokasi pemakaian ke Cost Center (opsional)"
              style={{
                background: hasCostCenter ? '#e0f2fe' : COLOR.bg,
                color: hasCostCenter ? '#0369a1' : COLOR.textLt,
                border: hasCostCenter ? 'none' : `1px dashed ${COLOR.border}`,
                borderRadius: hasCostCenter && onCostCenterClear ? `${RADIUS.sm} 0 0 ${RADIUS.sm}` : RADIUS.sm,
                padding: '5px 9px', fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
            >
              🏢 {hasCostCenter ? (item.CostCenterName || `#${item.C_CostCenter_ID}`) : 'Cost Center'}
            </button>
            {hasCostCenter && onCostCenterClear && (
              <button
                onClick={() => onCostCenterClear(item.M_Product_ID)}
                title="Hapus Cost Center"
                style={{
                  background: '#e0f2fe', color: '#0369a1', border: 'none',
                  borderLeft: '1px solid #bae6fd',
                  borderRadius: `0 ${RADIUS.sm} ${RADIUS.sm} 0`,
                  padding: '5px 7px', fontSize: '11px', fontWeight: 700,
                  cursor: 'pointer', flexShrink: 0,
                }}
              >✕</button>
            )}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center' }}>
          <QtyStepper value={item.Qty} onChange={q => onQtyChange(item.M_Product_ID, q)} size="sm" />
          <UomSelector item={item} onUomChange={(productId, uom) => onUomChange(productId, uom)} />
        </div>
      </div>

      {/* Description per line — OPSIONAL (M_InventoryLine.Description) */}
      {onDescriptionChange && (
        <input
          type="text"
          value={item.Description ?? ''}
          onChange={e => onDescriptionChange(item.M_Product_ID, e.target.value)}
          placeholder="📝 Keterangan (opsional)"
          maxLength={255}
          style={{
            width: '100%', boxSizing: 'border-box', marginTop: '8px',
            padding: '6px 9px', fontSize: '12px', color: COLOR.textDk,
            background: COLOR.surface, border: `1px solid ${COLOR.border}`,
            borderRadius: RADIUS.sm, outline: 'none',
          }}
        />
      )}

      {item.selectedUom && item.selectedUom.multiplyRate !== 1 && (
        <div style={{ marginTop: '6px', fontSize: '11px', color: COLOR.textLt }}>
          = {qtyInBaseUom} {item.uomOptions?.[0]?.Name || item.UomName} (UOM dasar)
        </div>
      )}

      {overStock && (
        <div style={{ marginTop: '6px', fontSize: '11px', color: COLOR.danger, fontWeight: 600 }}>
          ⚠ Qty ({qtyInBaseUom} {item.uomOptions?.[0]?.Name}) melebihi stok tersedia ({item.QtyOnHand})
        </div>
      )}
    </div>
  );
};

export default InternalUseCartItem;