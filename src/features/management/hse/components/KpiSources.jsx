import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DocumentModal from '@/features/workflow/components/DocumentModal';
import { fetchAll } from '@/shared/api/recordApi';
import { METRICS, MONTHS, sourceQuery } from '../utils/kpi';

// Dokumen yang punya layar sendiri di FlowPiere
const PAGES = {
  HSE_SEO_ID: ['SEO', '/hse/seo'], HSE_Permit_ID: ['Permit', '/permit'],
  HSE_HIRA_ID: ['HIRA', '/hse/hira'], HSE_WorkReference_ID: ['Work Reference', '/hse/work-reference'],
};

function relatedLinks(table, record) {
  const own = table === 'hse_seo' ? [['Buka SEO', `/hse/seo/${record.id}`]] : [];
  const related = Object.entries(PAGES).filter(([column]) => record[column]?.id)
    .map(([column, [label, path]]) => [`${label} ${record[column].identifier?.split('_')[0] ?? ''}`, `${path}/${record[column].id}`]);
  return [...own, ...related];
}

export default function KpiSources({ metric, year, month, orgId }) {
  const [state, setState] = useState({ loading: true, items: [] });
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let alive = true;
    setState({ loading: true, items: [] });
    Promise.all(METRICS[metric].sources.map(async (source) => (await fetchAll(source.table, sourceQuery(source, year, month, orgId)))
      .map((record) => ({ source, record }))))
      .then((lists) => alive && setState({ loading: false, items: lists.flat() }))
      .catch((e) => alive && setState({ loading: false, items: [], error: e.message }));
    return () => { alive = false; };
  }, [metric, year, month, orgId]);

  return (
    <section className="hsed-panel" aria-busy={state.loading}>
      <h2>Dokumen sumber: {METRICS[metric].label}, {month ? `${MONTHS[month - 1]} ` : ''}{year}</h2>
      {state.loading && <p className="hsed-empty">Memuat dokumen…</p>}
      {state.error && <p role="alert" className="hsed-alert">{state.error}</p>}
      {!state.loading && !state.error && !state.items.length && <p className="hsed-empty">Tidak ada dokumen pada periode ini.</p>}
      <ul className="hsed-docs">
        {state.items.map(({ source, record }) => (
          <li key={`${source.table}-${record.id}`}>
            <div>
              <strong>{record.DocumentNo || source.label}</strong>
              <span className="hsed-tag">{source.label}</span>
              {record.HSEStatus && <span className="hsed-tag">{record.HSEStatus.identifier ?? record.HSEStatus}</span>}
              <p>{String(record[source.date] || '').slice(0, 10).split('-').reverse().join('-')} · {record.Description || record.Finding || 'Tanpa uraian'}
                {source.table === 'hse_manhours' && ` · ${Number(record.ManHours).toLocaleString('id-ID')} jam`}</p>
            </div>
            <nav aria-label="Buka dokumen">
              {source.table !== 'hse_seo' && <button type="button" onClick={() => setOpen({ source, record })}>Detail</button>}
              {relatedLinks(source.table, record).map(([label, to]) => <Link key={to} to={to}>{label} →</Link>)}
            </nav>
          </li>
        ))}
      </ul>
      {open && (
        <DocumentModal title={open.source.label} onClose={() => setOpen(null)}
          activity={{ 'table-name': open.source.table, record_id: open.record.id, summary: open.record.Description || open.record.Finding }} />
      )}
    </section>
  );
}
