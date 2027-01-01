import { useCallback, useEffect, useState } from 'react';
import { idempiereApi, fkId } from '@/api/idempiereApi';
import { fetchAll, save } from '@/shared/api/recordApi';

const toBand = (r) => ({
  id: r.id,
  orgId: String(fkId(r.AD_Org_ID) ?? 0),
  RiskLevel: fkId(r.RiskLevel),
  MinScore: r.MinScore ?? '',
  MaxScore: r.MaxScore ?? '',
  IsAcceptable: r.IsAcceptable === true || r.IsAcceptable === 'Y',
  RequiredAction: r.RequiredAction || '',
});

const toCell = (r) => ({
  id: r.id,
  orgId: String(fkId(r.AD_Org_ID) ?? 0),
  likelihood: r.Likelihood,
  severity: r.Severity,
  level: fkId(r.RiskLevel),
});

// Validasi (rentang tumpang tindih, skor tidak tercakup) dilakukan org.nsoft.hse; di sini hanya meneruskan pesannya
export default function useRiskSetup() {
  const [bands, setBands] = useState([]);
  const [cells, setCells] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    const [band, cell, org] = await Promise.all([
      fetchAll('hse_riskband', '$filter=IsActive eq true&$orderby=MinScore'),
      fetchAll('hse_riskmatrix', '$filter=IsActive eq true&$orderby=Likelihood,Severity'),
      fetchAll('ad_org', '$filter=IsActive eq true and IsSummary eq false&$select=Name&$orderby=Name'),
    ]);
    setBands(band.map(toBand));
    setCells(cell.map(toCell));
    setOrgs(org.filter((o) => o.id > 0).map((o) => [String(o.id), o.Name]));
  }, []);

  useEffect(() => {
    load().catch((e) => setMessage({ error: true, text: e.message })).finally(() => setBusy(false));
  }, [load]);

  async function run(work, success) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await work();
      setMessage({ text: text || success });
      return true;
    } catch (e) {
      setMessage({ error: true, text: e.message });
      return false;
    } finally {
      await load().catch(() => {});
      setBusy(false);
    }
  }

  // Kode level dan organisasi hanya dikirim saat baris dibuat
  const saveBand = (orgId, band) => run(async () => {
    const values = {
      MinScore: Number(band.MinScore),
      MaxScore: Number(band.MaxScore),
      IsAcceptable: band.IsAcceptable,
      RequiredAction: band.RequiredAction || null,
    };
    await save('hse_riskband', band.id, band.id ? values : { ...values, AD_Org_ID: Number(orgId), RiskLevel: band.RiskLevel });
  }, 'Risk Level tersimpan.');

  const setCellLevel = (cell, level) => run(() => save('hse_riskmatrix', cell.id, { RiskLevel: level }), 'Sel matriks diperbarui.');

  // Proses HSE_GenerateRiskMatrix: membuat/memperbarui sel dari rentang skor
  const generate = (maxLikelihood, maxSeverity) => run(async () => {
    const result = await idempiereApi('/processes/hse_generateriskmatrix', {
      method: 'POST',
      body: JSON.stringify({ MaxLikelihood: maxLikelihood, MaxSeverity: maxSeverity }),
    });
    if (result?.isError) throw new Error(result.summary || 'Matriks gagal dibuat');
    return result?.summary;
  }, 'Matriks dibuat.');

  return { bands, cells, orgs, busy, message, saveBand, setCellLevel, generate };
}
