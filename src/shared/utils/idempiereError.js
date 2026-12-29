// Ubah error REST iDempiere menjadi informasi yang bisa ditindaklanjuti
const RULES = [
  [/null value in column "([^"]+)"/i, (m) => `Kolom "${m[1]}" wajib diisi.`],
  [/Fill ?mandatory( fields?)?:?\s*([^\n]+)/i, (m) => `Kolom wajib belum diisi: ${m[2]}`],
  [/duplicate key[\s\S]*?Key \(([^)]+)\)=\(([^)]+)\)/i, (m) => `Data sudah ada: ${m[1]} = ${m[2]}. Gunakan nilai lain.`],
  [/duplicate key|Require unique data:?\s*([^\n]*)/i, (m) => `Data harus unik${m[1] ? `: ${m[1]}` : ''}. Cek Search Key, nama atau email.`],
  [/violates foreign key|dependent record|Cannot delete/i, () => 'Data masih dipakai record lain. Nonaktifkan saja.'],
  [/value too long[^(]*\((\d+)\)/i, (m) => `Isian terlalu panjang (maksimal ${m[1]} karakter).`],
  [/is not a valid column of table/i, (m, raw) => `Nama kolom tidak dikenali server: ${raw}`],
  [/password/i, (m, raw) => `Password ditolak server: ${raw}`],
  [/AccessCannot|access denied|not allowed|forbidden/i, () => 'Role Anda tidak punya akses untuk aksi ini.'],
  [/Failed to fetch|NetworkError/i, () => 'Server tidak bisa dihubungi. Periksa koneksi.'],
];

export function describeError(err) {
  const raw = err?.message || String(err || 'Kesalahan tidak diketahui');
  const rule = RULES.find(([re]) => re.test(raw));
  if (rule) return rule[1](raw.match(rule[0]), raw);
  if (err?.status === 403) return 'Role Anda tidak punya akses untuk aksi ini.';
  return raw;
}

export function errorInfo(title, err, message) {
  return {
    title,
    message: message || describeError(err),
    raw: err ? [err.status && `HTTP ${err.status}`, err.title, err.message].filter(Boolean).join(' | ') : '',
  };
}
