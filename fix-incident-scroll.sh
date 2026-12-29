#!/bin/sh
# Jalankan dari root repo flowpiere. Membungkus IncidentPage dengan area scroll, apa pun isi halamannya.
set -e
F=src/features/hse/pages/IncidentPage.jsx
grep -q '^export default function IncidentPage()' "$F" || { echo "Tidak diubah: deklarasi IncidentPage tidak ditemukan atau sudah dipatch."; exit 1; }
grep -q 'IncidentScrollPage' "$F" && { echo "Sudah dipatch."; exit 0; }
sed -i 's/^export default function IncidentPage()/function IncidentContent()/' "$F"
cat >> "$F" <<'JSX'

// Scroll halaman: tinggi mengikuti sisa layar, isi dibiarkan memanjang
import useIncidentHeight from '../shared/hooks/useFillHeight';

const INCIDENT_SCROLL_CSS = `
.inc-scroll-page > *, .inc-scroll-page .permit-wrap, .inc-scroll-page .permit-wrap > * {
  height: auto !important; max-height: none !important; overflow: visible !important;
}`;

export default function IncidentScrollPage() {
  const [ref, height] = useIncidentHeight();
  return (
    <div ref={ref} className="inc-scroll-page" style={{ height, overflowY: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 24 }}>
      <style>{INCIDENT_SCROLL_CSS}</style>
      <IncidentContent />
    </div>
  );
}
JSX
echo "Selesai: $F"
