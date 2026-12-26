// Rekap HSE_KPI_V dan aturan penelusuran ke dokumen sumbernya (mengikuti SQL view)
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const COUNTS = ['IncidentCount', 'RecordableCount', 'LostTimeCount', 'NearMissCount', 'SeoCount',
  'SeoReporterCount', 'SeoClosedCount', 'CapaCount', 'CapaClosedCount', 'ManHours'];

const ratio = (a, factor, b) => (b ? (a * factor) / b : null);

// View memberi satu baris per organisasi per bulan: jumlahkan, lalu hitung ulang rasionya
export function summarize(rows) {
  const t = Object.fromEntries(COUNTS.map((c) => [c, rows.reduce((s, r) => s + Number(r[c] || 0), 0)]));
  return {
    ...t,
    TRIR: ratio(t.RecordableCount, 200000, t.ManHours),
    LTIFR: ratio(t.LostTimeCount, 1000000, t.ManHours),
    SeoClosureRate: ratio(t.SeoClosedCount, 100, t.SeoCount),
    CapaClosureRate: ratio(t.CapaClosedCount, 100, t.CapaCount),
  };
}

export const monthKey = (row) => String(row.DateDoc).slice(0, 7);

// Bulan berturut-turut tanpa LTI, dihitung mundur sampai LTI terakhir atau awal data
export function monthsWithoutLti(rows, now = new Date()) {
  if (!rows.length) return null;
  const index = (key) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
  const current = now.getFullYear() * 12 + now.getMonth();
  const lti = rows.filter((r) => Number(r.LostTimeCount) > 0).map((r) => index(monthKey(r)));
  if (lti.length) return Math.max(0, current - Math.max(...lti));
  return Math.max(0, current - Math.min(...rows.map((r) => index(monthKey(r)))) + 1);
}

const incident = (filter) => ({ table: 'hse_incident', label: 'Incident', date: 'EventDate', filter });
const seo = (filter) => ({ table: 'hse_seo', label: 'SEO', date: 'EventDate', filter });

export const METRICS = {
  IncidentCount: { label: 'Insiden', sources: [incident()] },
  RecordableCount: { label: 'Recordable', sources: [incident('IsRecordable eq true')] },
  LostTimeCount: { label: 'Lost Time Injury', sources: [incident('IsLostTime eq true')] },
  NearMissCount: { label: 'Near Miss', sources: [incident("Classification eq 'NM'"), seo("ObservationType eq 'NM'")] },
  SeoCount: { label: 'SEO', sources: [seo()] },
  CapaCount: { label: 'CAPA', sources: [{ table: 'hse_capa', label: 'CAPA', date: 'DateDoc' }] },
  ManHours: { label: 'Man Hours', sources: [{ table: 'hse_manhours', label: 'Man Hours', date: 'DateDoc' }] },
};

// month 0 = seluruh tahun
export function sourceQuery(source, year, month, orgId) {
  const pad = (n) => String(n).padStart(2, '0');
  const from = `${year}-${pad(month || 1)}-01`;
  const to = !month || month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  const filter = ['IsActive eq true', `${source.date} ge '${from}'`, `${source.date} lt '${to}'`,
    source.filter, orgId && `AD_Org_ID eq ${orgId}`].filter(Boolean).join(' and ');
  return `$filter=${filter}&$orderby=${source.date} desc`;
}
