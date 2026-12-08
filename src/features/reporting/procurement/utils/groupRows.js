// Mengelompokkan baris (1 baris = 1 PO / 1 requisition tanpa PO) menjadi grup
// yang terhubung lewat requisition. Tiap grup dipecah menjadi sub-baris
// (requisition, PO) dengan info rowSpan untuk kolom Requisition dan kolom PO+hilir.
export function groupRows(rows) {
    // union-find: dua baris bergabung jika berbagi requisition
    const parent = rows.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (a, b) => { parent[find(a)] = find(b); };
    const owner = new Map();
    rows.forEach((r, i) => r.reqs.forEach((q) => {
      if (owner.has(q.id)) union(i, owner.get(q.id));
      else owner.set(q.id, i);
    }));
  
    // Map menjaga urutan kemunculan pertama, jadi urutan grup mengikuti urutan rows
    const comps = new Map();
    rows.forEach((r, i) => {
      const k = find(i);
      if (!comps.has(k)) comps.set(k, []);
      comps.get(k).push(r);
    });
  
    return [...comps.values()].map((members) => {
      // urutan requisition = urutan kemunculan di baris yang sudah diurutkan
      const reqById = new Map();
      members.forEach((r) => r.reqs.forEach((q) => { if (!reqById.has(q.id)) reqById.set(q.id, q); }));
  
      const pairs = [];
      reqById.forEach((req, qid) => {
        members.filter((r) => r.reqs.some((q) => q.id === qid))
          .forEach((row) => pairs.push({ req, row }));
      });
      members.filter((r) => !r.reqs.length).forEach((row) => pairs.push({ req: null, row }));
  
      // span[i] = { span } di baris pertama sebuah blok, null = sel dilewati (sudah di-merge)
      const spans = (keyFn) => {
        const out = new Array(pairs.length).fill(null);
        const pos = new Map();
        pairs.forEach((p, i) => {
          const k = keyFn(p);
          if (k == null) { out[i] = { span: 1 }; return; }
          if (!pos.has(k)) pos.set(k, []);
          pos.get(k).push(i);
        });
        pos.forEach((list) => {
          const contiguous = list.every((v, j) => j === 0 || v === list[j - 1] + 1);
          if (contiguous) out[list[0]] = { span: list.length };
          else list.forEach((i) => { out[i] = { span: 1 }; }); // fallback: tidak di-merge
        });
        return out;
      };
      const reqSpan = spans((p) => p.req?.id);
      const rowSpan = spans((p) => p.row.key);
  
      return {
        key: members[0].key,
        pairs: pairs.map((p, i) => ({ ...p, reqSpan: reqSpan[i], rowSpan: rowSpan[i] })),
      };
    });
  }