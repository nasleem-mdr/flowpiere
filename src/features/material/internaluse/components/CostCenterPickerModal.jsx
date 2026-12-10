/**
 * CostCenterPickerModal.jsx
 * Picker Cost Center (C_CostCenter) untuk Internal Use — padanan
 * ChargePickerModal. Cost Center OPSIONAL di M_InventoryLine, jadi
 * pengosongan dilakukan dari tombol ✕ di InternalUseCartItem (bukan di sini).
 *
 * onSelect menerima { C_CostCenter_ID, Value, Name }.
 *
 * ⚠️ Asumsi tabel/kolom: /models/c_costcenter dengan kolom C_CostCenter_ID,
 * Value, Name, IsActive. Sesuaikan kalau nama tabel/kolom di instance
 * iDempiere-mu berbeda.
 */
import React, { useState, useEffect, useRef } from 'react';
import { idempiereApi } from '@/api/idempiereApi';
import { COLOR, RADIUS } from '@/utils/styleTokens';

const PAGE_SIZE = 50;

const CostCenterPickerModal = ({ isOpen, onClose, onSelect }) => {
  const [search, setSearch]   = useState('');
  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const reqRef = useRef(0);

  // Reset pencarian tiap kali modal dibuka
  useEffect(() => {
    if (isOpen) setSearch('');
  }, [isOpen]);

  // Fetch (debounced) — hasil request lama diabaikan kalau sudah ada yang baru
  useEffect(() => {
    if (!isOpen) return;
    const reqId = ++reqRef.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const q = search.trim().toLowerCase().replace(/'/g, "''");
        const filter = ['IsActive eq true'];
        if (q) filter.push(`(contains(tolower(Name),'${q}') or contains(tolower(Value),'${q}'))`);

        const res = await idempiereApi(
          `/models/c_costcenter?$select=C_CostCenter_ID,Value,Name` +
          `&$filter=${filter.join(' and ')}` +
          `&$orderby=Name&$top=${PAGE_SIZE}`
        );
        if (reqId !== reqRef.current) return;
        // iDempiere REST mengembalikan primary key sebagai `id` (kolom
        // C_CostCenter_ID sering TIDAK ikut di record) — normalisasi di sini
        // supaya key list & payload onSelect selalu punya ID yang valid.
        setItems(
          (res.records || [])
            .map(r => ({ ...r, C_CostCenter_ID: r.C_CostCenter_ID ?? r.id }))
            .filter(r => r.C_CostCenter_ID != null)
        );
      } catch (err) {
        if (reqId !== reqRef.current) return;
        setItems([]);
        setError(err.message || 'Gagal memuat Cost Center.');
      } finally {
        if (reqId === reqRef.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, search]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 400, padding: '16px',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: COLOR.surface, borderRadius: RADIUS.md, width: '100%',
          maxWidth: '420px', maxHeight: '80vh', display: 'flex',
          flexDirection: 'column', overflow: 'hidden',
        }}
      >
        <div style={{
          padding: '12px 14px', borderBottom: `1px solid ${COLOR.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span style={{ fontWeight: 700, fontSize: '14px', color: COLOR.textDk }}>
            🏢 Pilih Cost Center <span style={{ fontWeight: 400, color: COLOR.textLt }}>(opsional)</span>
          </span>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', color: COLOR.textLt }}
          >✕</button>
        </div>

        <div style={{ padding: '10px 14px', borderBottom: `1px solid ${COLOR.border}` }}>
          <input
            autoFocus
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Cari kode / nama Cost Center..."
            style={{
              width: '100%', boxSizing: 'border-box', padding: '9px 12px',
              border: `1.5px solid ${COLOR.border}`, borderRadius: RADIUS.md,
              fontSize: '14px', color: COLOR.textDk, background: COLOR.bg, outline: 'none',
            }}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '24px', color: COLOR.textLt, fontSize: '13px' }}>
              Memuat...
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '24px', color: COLOR.danger, fontSize: '13px', whiteSpace: 'pre-wrap' }}>
              {error}
            </div>
          ) : items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px', color: COLOR.textLt, fontSize: '13px' }}>
              Cost Center tidak ditemukan.
            </div>
          ) : (
            items.map(cc => (
              <button
                key={cc.C_CostCenter_ID}
                onClick={() => onSelect({
                  C_CostCenter_ID: cc.C_CostCenter_ID,
                  Value: cc.Value,
                  Name: cc.Name,
                })}
                style={{
                  display: 'block', width: '100%', textAlign: 'left',
                  background: 'none', border: 'none', cursor: 'pointer',
                  padding: '10px 14px', borderBottom: `1px solid ${COLOR.border}`,
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 600, color: COLOR.textDk }}>{cc.Name}</div>
                {cc.Value && (
                  <div style={{ fontSize: '11px', color: COLOR.textLt }}>{cc.Value}</div>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CostCenterPickerModal;