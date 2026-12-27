import React, { useEffect, useState } from 'react';
import { searchLookup } from '../api/requestApi';

export default function LookupField({ source: [table, columns], value, label, disabled, className, onChange }) {
  const [text, setText] = useState(null); // null = tidak sedang mencari
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let live = true;
    setRows([]);
    if (!text || text.trim().length < 2) return undefined;
    const timer = setTimeout(() => searchLookup(table, columns, text).then((r) => live && setRows(r)).catch(() => {}), 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text, table]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative">
      <input className={className} disabled={disabled} placeholder="Ketik minimal 2 huruf" autoComplete="off"
        value={text ?? (value ? label || `#${value}` : '')}
        onChange={(e) => { setText(e.target.value); if (!e.target.value) onChange(''); }}
        onBlur={() => setText(null)} />
      {rows.length > 0 && text !== null && (
        <ul className="absolute z-20 max-h-56 w-full overflow-auto rounded-md border border-cyan-300 bg-white shadow-lg">
          {rows.map(([id, name]) => (
            <li key={id} className="cursor-pointer px-3 py-2 hover:bg-cyan-50"
              onMouseDown={(e) => { e.preventDefault(); onChange(String(id), name); setText(null); }}>{name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
