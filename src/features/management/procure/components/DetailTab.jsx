import React, { useEffect, useRef, useState } from 'react';
import { fkId } from '@/api/idempiereApi';
import { fetchAll } from '@/shared/api/recordApi';
import { PROCURE_LISTS } from '../procureForms';
import RowForm from './RowForm';
import IconAction from './IconAction';

import './DetailTab.css';

const LABELS = { RequestedText: 'Diminta', NSP_ResourceType: 'Jenis', LineStatus: 'Status', IsNeedSurvey: 'Wajib Survey' };

function cell(row, [name, , type, , source], options) {
  const v = row[name];
  if (type === 'check') return v === true || v === 'Y' ? '✓' : '';
  if (v == null || v === '') return '';
  if (type === 'ref' || type === 'select') {
    const list = PROCURE_LISTS[source] || options[source] || [];
    return v.identifier ?? list.find(([k]) => String(k) === String(fkId(v)))?.[1] ?? fkId(v);
  }
  if (type === 'number') return Number(v).toLocaleString('id-ID');
  if (type === 'date') return v.slice(0, 10);
  if (type === 'datetime-local') return v.slice(0, 16).replace('T', ' ');
  return v;
}

const info = (row, f) => (f === 'IsNeedSurvey' ? (row[f] === true || row[f] === 'Y' ? '✓' : '') : row[f]?.identifier ?? row[f] ?? '');

// Satu tab detail ala window iDempiere: Table (daftar) atau Grid (form satu record)
export default function DetailTab({ tab, tabs, tabIndex = 0, onTab, parentId, doc, options, act, busy, version, actions }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [view, setView] = useState('table');
  const [selected, setSelected] = useState(null); // id record; null = baru
  const canAdd = !tab.noAdd && ['DR', 'NA', 'IN'].includes(fkId(doc.DocStatus));
  const index = rows.findIndex((r) => r.id === selected);
  const row = rows[index];
  const extra = tab.info || [];
  const isChild = !tabs;
  const firstLoad = useRef(true);

  useEffect(() => {
    fetchAll(tab.table, `$filter=${tab.parent} eq ${parentId}${tab.type ? ` and NSP_ResourceType eq '${tab.type}'` : ''}&$orderby=${tab.table}_ID`)
      .then((r) => {
        setRows(r); setError('');
        // Tab anak yang masih kosong langsung menampilkan form isian, sekali saja
        if (firstLoad.current && isChild && canAdd && !r.length) { setSelected(null); setView('grid'); }
        firstLoad.current = false;
      }).catch((e) => setError(e.message));
  }, [tab.table, tab.parent, parentId, version]);

  const open = (id) => { setSelected(id); setView('grid'); };
  const toTable = () => setView('table');
  const showGrid = () => {
    if (row) return open(row.id);
    return open(rows[0]?.id ?? null);
  };

  return (
    <>
      <div className="permit-tabs border-b border-slate-300">
        {(tabs || [tab]).map((t, i) => (
          <button type="button" key={t.label} aria-pressed={i === tabIndex} onClick={() => onTab?.(i)}>{t.label}</button>
        ))}
        <span className="proc-spacer" />
        {actions}
        {canAdd && <IconAction action="add" label={`Tambah ${tab.label}`} disabled={busy} onClick={() => open(null)} />}
        <span className="proc-view" role="group" aria-label="Mode tampilan">
          <button type="button" aria-pressed={view === 'grid'} disabled={!rows.length && !canAdd} onClick={showGrid}>Grid</button>
          <button type="button" aria-pressed={view === 'table'} onClick={toTable}>Table</button>
        </span>
      </div>
      {error && <p role="alert" className="permit-count text-rose-700">{error}</p>}

      {view === 'table' ? (
        <>
          <div className="permit-table">
            <table className="w-full">
              <thead>
                <tr>{extra.map((f) => <th key={f}>{LABELS[f] || f}</th>)}{tab.fields.map(([f, label]) => <th key={f}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} tabIndex={0} className={r.id === selected ? 'is-selected' : ''} onClick={() => open(r.id)} onKeyDown={(e) => e.key === 'Enter' && open(r.id)}>
                    {extra.map((f) => <td key={f}>{info(r, f)}</td>)}
                    {tab.fields.map((f) => <td key={f[0]} className={f[2] === 'number' ? 'is-number' : ''}>{cell(r, f, options)}</td>)}
                  </tr>
                ))}
                {!rows.length && <tr><td className="permit-empty" colSpan={extra.length + tab.fields.length}>Belum ada data.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="permit-count border-t border-slate-300">{rows.length} record</p>
        </>
      ) : (
        <div className="proc-grid">
          {(selected === null || row) && (
            <RowForm key={row ? `${row.id}-${row.Updated}` : 'new'} used={new Set(rows.map((r) => fkId(r.M_Product_ID)))} tab={tab} row={row} parentId={parentId} doc={doc} options={options} act={act} busy={busy} onDone={toTable}
              nav={row && { text: `${index + 1} / ${rows.length}`, prev: rows[index - 1] && (() => setSelected(rows[index - 1].id)), next: rows[index + 1] && (() => setSelected(rows[index + 1].id)) }} />
          )}
          {row && tab.child && (
            <div className="proc-child border border-slate-300">
              <DetailTab key={row.id} tab={tab.child} parentId={row.id} doc={doc} options={options} act={act} busy={busy} version={version} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
