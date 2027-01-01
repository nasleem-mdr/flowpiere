import React, { useState } from 'react';
import IconButton from './IconButton';
import { DETAIL_TABS } from '../utils/permitFields';
import WeatherHistory from './WeatherHistory';
import { fieldCls, fieldStyle } from './PermitHeaderForm';
import { fromApi } from '@/shared/api/recordApi';
import { fkId } from '@/api/idempiereApi';

// Diisi server dari master unit, jadi tidak bisa diketik selama unit terpilih
const FROM_UNIT = ['Name', 'CertificateNo', 'CertificateExpiry', 'IsCertified'];
const CERTIFICATE = ['CertificateNo', 'CertificateExpiry', 'IsCertified'];
const isTrue = (v) => v === true || v === 'Y';

export default function PermitDetail({ doc, header, status, busy, options, rows, patchRow, addRow, dropRow }) {
  const [tab, setTab] = useState('personnel');
  // Tab Cuaca (HSE_WeatherSnapshot) hanya baca, jadi tidak ada di DETAIL_TABS yang ikut disimpan
  const isWeather = tab === 'weather';
  const { cols, open, noDelete, label } = DETAIL_TABS[tab] ?? { cols: [], open: [], label: 'Cuaca' };
  const tabOpen = !!doc && open.includes(status);
  const mandatory = rows.checklist.filter((r) => r.IsMandatory);

  const today = new Date().toLocaleDateString('en-CA');
  const permitEnd = (header.EndTime || '').slice(0, 10);
  // Sama dengan expiryWarning di MPermitPersonnel
  const isExpired = (value) => {
    const expiry = fromApi(value, 'date');
    return !!expiry && expiry < (permitEnd || today);
  };
  const certificatesOf = (templateId) => options.certificates.filter((c) => String(fkId(c.HSE_PersonnelTemplate_ID)) === String(templateId));
  const certificateValues = (c) => ({
    HSE_PersonnelDetail_ID: c ? String(c.id) : '',
    PersonnelRole: c?.PersonnelRole ?? '',
    CertificateNo: c?.CertificateNo ?? '',
    CertificateExpiry: fromApi(c?.CertificateExpiry, 'date'),
  });

  // Sama dengan PersonnelCallout: satu sertifikat aktif langsung terpilih
  const pickTemplate = (key, value) => {
    const t = options.templates.find((x) => String(x.id) === value);
    const list = t ? certificatesOf(value) : [];
    patchRow('personnel', key, { HSE_PersonnelTemplate_ID: value, Name: t?.Name ?? '', ...certificateValues(list.length === 1 ? list[0] : null) });
  };

  const certificateSelect = (row, props) => {
    if (!row.HSE_PersonnelTemplate_ID) return <span className="text-neutral-500">Isian manual</span>;
    const list = certificatesOf(row.HSE_PersonnelTemplate_ID);
    const current = String(row.HSE_PersonnelDetail_ID ?? '');
    const known = list.some((c) => String(c.id) === current);
    return (
      <select {...props} className={`${fieldCls} min-w-48`} disabled={!tabOpen || (!list.length && !current)}
        onChange={(e) => patchRow('personnel', row.key, certificateValues(list.find((c) => String(c.id) === e.target.value)))}>
        <option value="">{list.length ? 'Pilih sertifikat...' : 'Belum ada sertifikat'}</option>
        {current && !known && <option value={current}>{row.CertificateNo || `#${current}`}</option>}
        {list.map((c) => {
          const used = String(c.id) !== current && rows.personnel.some((r) => r.key !== row.key && String(r.HSE_PersonnelDetail_ID) === String(c.id));
          const expired = isExpired(c.CertificateExpiry);
          const blocked = expired && isTrue(c.IsBlockIfExpired);
          const reason = used ? 'sudah dipakai' : blocked ? 'expired, ditolak' : expired ? 'expired' : '';
          return (
            <option key={c.id} value={c.id} disabled={String(c.id) !== current && (used || blocked)}>
              {[c.CertificateName, c.CertificateNo].filter(Boolean).join(' - ') || c.PersonnelRole}{reason && ` (${reason})`}
            </option>
          );
        })}
      </select>
    );
  };

  // Alasan unit tidak bisa dipilih (server juga menolaknya)
  const unavailable = (unit, row) => {
    if (isTrue(unit.IsOutOfService)) return 'rusak';
    const expiry = fromApi(unit.CertificateExpiry, 'date');
    if (expiry && expiry < today) return 'sertifikat expired';
    return rows.equipment.some((r) => r.key !== row.key && String(r.HSE_Equipment_ID) === String(unit.id)) ? 'sudah dipakai' : '';
  };

  const categoryOf = (unit) => String(fkId(unit?.HSE_EquipmentTemplate_ID) ?? '');
  const categories = options.categories.filter((c) => fkId(c.PermitType) === fkId(header.PermitType));

  // Sama dengan EquipmentTemplateCallout: unit dari kategori lain dilepas
  const pickCategory = (row, value) => {
    const category = options.categories.find((c) => String(c.id) === value);
    const unit = options.equipment.find((x) => String(x.id) === String(row.HSE_Equipment_ID));
    const keepUnit = !category || (!!unit && categoryOf(unit) === value);
    patchRow('equipment', row.key, {
      HSE_EquipmentTemplate_ID: value,
      ...(!keepUnit && {
        HSE_Equipment_ID: '', Name: category.Name, CertificateNo: '', CertificateExpiry: '', IsCertified: false,
        IsCertificateRequired: isTrue(category.IsCertificateRequired),
      }),
    });
  };

  // Sama dengan EquipmentCallout di org.nsoft.hse
  const pickUnit = (row, value) => {
    const unit = options.equipment.find((x) => String(x.id) === value);
    patchRow('equipment', row.key, unit ? {
      HSE_Equipment_ID: value,
      HSE_EquipmentTemplate_ID: categoryOf(unit) || row.HSE_EquipmentTemplate_ID || '',
      Name: unit.Name ?? '',
      CertificateNo: unit.CertificateNo ?? '',
      CertificateExpiry: fromApi(unit.CertificateExpiry, 'date'),
      IsCertificateRequired: isTrue(unit.IsCertificateRequired) || !!row.IsCertificateRequired,
      IsCertified: !!unit.CertificateNo,
    } : { HSE_Equipment_ID: '', CertificateNo: '', CertificateExpiry: '', IsCertified: false });
  };

  const certificateRequired = rows.equipment.filter((r) => r.IsCertificateRequired);
  const certificateReady = certificateRequired.filter((r) => r.IsCertified && r.CertificateNo
    && !(r.CertificateExpiry && r.CertificateExpiry < permitEnd));

  const SOURCE_LABELS = { TP: 'Template', JS: 'JSA', MN: 'Manual' };

  const cell = (row, [f, l, type]) => {
    if (type === 'source') return SOURCE_LABELS[row[f]] ?? 'Manual';
    const fromJsa = row.ChecklistSource === 'JS';
    // Uraian JSA bisa lebih panjang dari kolom Name
    if (fromJsa && f === 'Name') return <p className="min-w-64 text-left">{row.Description || row.Name}</p>;
    // Setelah unit dilepas, server mengosongkan sertifikat saat simpan: isi manual sesudahnya
    const fromUnit = tab === 'equipment' && ((!!row.HSE_Equipment_ID && FROM_UNIT.includes(f))
      || (!row.HSE_Equipment_ID && row.hadUnit && CERTIFICATE.includes(f)));
    if (type === 'check') return <input type="checkbox" aria-label={l} className="size-5 accent-cyan-500" checked={!!row[f]} disabled={!tabOpen || fromUnit || (fromJsa && f === 'IsMandatory')} onChange={(e) => patchRow(tab, row.key, { [f]: e.target.checked })} />;
    const props = { 'aria-label': l, className: fieldCls, style: fieldStyle, value: row[f] ?? '' };
    if (type === 'certificate') return certificateSelect(row, props);
    if (type === 'template') {
      const current = String(row[f] ?? '');
      return (
        <select {...props} disabled={!tabOpen} onChange={(e) => pickTemplate(row.key, e.target.value)}>
          <option value="">Orang luar (manual)</option>
          {current && !options.templates.some((t) => String(t.id) === current) && <option value={current}>{row.Name}</option>}
          {options.templates.map((t) => <option key={t.id} value={t.id}>{t.Name}</option>)}
        </select>
      );
    }
    if (type === 'category') {
      const current = String(row[f] ?? '');
      return (
        <select {...props} className={`${fieldCls} min-w-40`} disabled={!tabOpen} onChange={(e) => pickCategory(row, e.target.value)}>
          <option value="">Semua kategori</option>
          {current && !categories.some((c) => String(c.id) === current) && <option value={current}>{options.categories.find((c) => String(c.id) === current)?.Name ?? row.Name}</option>}
          {categories.map((c) => <option key={c.id} value={c.id}>{c.Name}</option>)}
        </select>
      );
    }
    if (type === 'equipment') {
      const current = String(row[f] ?? '');
      const category = String(row.HSE_EquipmentTemplate_ID ?? '');
      const units = options.equipment.filter((x) => !category || categoryOf(x) === category);
      return (
        <select {...props} className={`${fieldCls} min-w-48`} disabled={!tabOpen} onChange={(e) => pickUnit(row, e.target.value)}>
          <option value="">Pilih unit...</option>
          {current && !units.some((x) => String(x.id) === current) && <option value={current}>{row.Name}</option>}
          {units.map((x) => {
            const reason = String(x.id) === current ? '' : unavailable(x, row);
            return <option key={x.id} value={x.id} disabled={!!reason}>{[x.Value, x.Name].filter(Boolean).join(' - ')}{reason && ` (${reason})`}</option>;
          })}
        </select>
      );
    }
    const locked = fromUnit || (fromJsa && f === 'SeqNo') || (tab === 'personnel' && (f === 'SeqNo' || !!row.HSE_PersonnelTemplate_ID));
    const warn = tab === 'personnel' && f === 'CertificateExpiry' && isExpired(row[f]);
    return (
      <>
        <input type={type} {...props} disabled={!tabOpen || locked} onChange={(e) => patchRow(tab, row.key, { [f]: e.target.value })} />
        {warn && <p className="text-xs text-rose-700">Expired, tidak mencakup masa permit</p>}
      </>
    );
  };

  return (
    <section>
      <div className="flex items-center justify-between gap-3 border-y-2 border-cyan-300" style={{ padding: '10px clamp(16px, 4vw, 56px)' }}>
        <div className="flex gap-4 overflow-x-auto">
          {[...Object.entries(DETAIL_TABS), ['weather', { label: 'Cuaca' }]].map(([k, t]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="whitespace-nowrap text-sm font-bold uppercase" style={{ padding: '8px 2px', borderBottom: `4px solid ${tab === k ? '#22d3ee' : '#e5e5e5'}` }}>{t.label}</button>
          ))}
        </div>
        {!isWeather && <IconButton icon="plus" label={`Tambah ${label.toLowerCase()}`} variant="add" disabled={!tabOpen || busy} onClick={() => addRow(tab)} />}
      </div>
      {tab === 'checklist' && <p className="text-xs font-semibold" style={{ padding: '12px 24px 0' }}>{mandatory.filter((r) => r.IsChecked).length} dari {mandatory.length} item wajib sudah dicek</p>}
      {tab === 'equipment' && certificateRequired.length > 0 && <p className="text-xs font-semibold" style={{ padding: '12px 24px 0' }}>{certificateReady.length} dari {certificateRequired.length} alat wajib sertifikat sudah lengkap</p>}
      {isWeather ? <WeatherHistory permitId={doc?.id} stamp={doc?.Updated} /> : (
      <div className="overflow-x-auto" style={{ padding: '12px clamp(16px, 4vw, 56px) 24px' }}>
        <table className="w-full min-w-[900px] text-sm">
          <thead><tr>{cols.map(([f, l]) => <th key={f} className="p-1 text-center font-normal">{l}</th>)}<th /></tr></thead>
          <tbody>
            {rows[tab].map((row) => (
              <tr key={row.key}>
                {cols.map((col) => <td key={col[0]} className={`p-1 text-center ${col[2] === 'number' ? 'w-20' : ''}`}>{cell(row, col)}</td>)}
                <td className="w-12 p-1 text-center">
                  {tabOpen && (!noDelete || !row.id) && row.ChecklistSource !== 'JS' && <IconButton icon="minus" label="Hapus baris" variant="remove" size={25} disabled={busy} onClick={() => dropRow(tab, row)} />}
                    
                </td>
              </tr>
            ))}
            {!rows[tab].length && <tr><td colSpan={cols.length + 1} className="p-6 text-center text-neutral-500">
              {!doc ? 'Simpan header dulu untuk mengisi detail.' : tab === 'monitor' && !tabOpen ? 'Monitoring bisa diisi setelah permit aktif.' : 'Belum ada data.'}
            </td></tr>}
          </tbody>
        </table>
      </div>
      )}
    </section>
  );
}