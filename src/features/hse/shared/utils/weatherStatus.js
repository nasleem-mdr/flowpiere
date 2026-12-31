import { fkId } from '@/api/idempiereApi';

const older = (v, hours) => !v || Date.now() - new Date(v).getTime() > hours * 3600000;

// Dipakai WeatherBanner (PermitPage) dan Dashboard, supaya arti "aman" sama
export function weatherState(data) {
  const warningStale = older(data.WarningCheckedAt, 1);
  const warning = data.WarningText && (!data.WarningExpires || new Date(data.WarningExpires) > new Date()) ? data.WarningText : '';
  const forecastStale = older(data.FetchedAt, 13);
  // Data basi tidak boleh terbaca sebagai "aman"
  const level = warning ? 'danger' : warningStale || forecastStale ? 'unknown' : 'safe';
  return { warning, warningStale, forecastStale, level };
}

// Lokasi khusus Work Reference; bila tidak ada, pakai lokasi umum
export function locationsFor(rows, workReferenceId) {
  const own = rows.filter((r) => workReferenceId && String(fkId(r.HSE_WorkReference_ID)) === String(workReferenceId));
  return own.length ? own : rows.filter((r) => !r.HSE_WorkReference_ID);
}
