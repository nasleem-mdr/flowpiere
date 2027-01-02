import React, { useState } from 'react';
import useTemplateCrud from '../hooks/useTemplateCrud';
import ConfirmModal from './ConfirmModal';
import IconButton from './IconButton';
import DetailView from './DetailView';

// Detail unit alat & sertifikat personil
export default function TemplateLines({ table, parent, fields, order, defaults, title, noun, nameOf, validate }) {
  const data = useTemplateCrud({ table, fields, order, parent });
  const [drafts, setDrafts] = useState({});
  const [news, setNews] = useState([]);
  const [removing, setRemoving] = useState(null);

  const add = () => {
    const key = `new-${Date.now()}`;
    setNews((n) => [...n, { key, ...defaults }]);
    return key;
  };
  const lines = [...data.rows.map((r) => ({ ...r, key: r.id })), ...news];
  const change = (line, f, v) => setDrafts((d) => ({ ...d, [line.key]: { ...line, ...d[line.key], [f]: v } }));
  const forget = (key) => {
    setDrafts(({ [key]: _, ...rest }) => rest);
    setNews((n) => n.filter((x) => x.key !== key));
  };
  const save = async (line) => {
    const missing = fields.filter(([f, , type, required]) => required && type !== 'check' && !line[f]);
    if (missing.length) return window.alert(`Lengkapi dulu: ${missing.map((f) => f[1]).join(', ')}`);
    const invalid = validate?.(line);
    if (invalid) return window.alert(invalid);
    if (await data.saveRow(line.id, line)) forget(line.key);
    return null;
  };

  const columns = fields.map(([name, label, type, required]) => ({ name, label, type, required: required && type !== 'check' }));

  return (
    <>
      <DetailView title={title} fields={columns} rows={lines.map((l) => drafts[l.key] || l)} busy={data.busy} message={data.message}
        onAdd={add} addLabel={`Tambah ${noun}`} onChange={change} isDirty={(l) => !!drafts[l.key]}
        empty={`Belum ada ${noun}. Klik tombol +.`}
        actions={(line) => (
          <>
            <IconButton icon="save" label="Simpan" variant="add" size={32} disabled={data.busy || (!!line.id && !drafts[line.key])} onClick={() => save(line)} />
            <IconButton icon="trash" label="Hapus" variant="remove" size={32} disabled={data.busy} onClick={() => (line.id ? setRemoving(line) : forget(line.key))} />
          </>
        )} />
      <ConfirmModal
        isOpen={!!removing}
        title={`Hapus ${noun}`}
        message={`${removing ? nameOf(removing) : ''} akan dinonaktifkan dan tidak tampil lagi.`}
        confirmLabel="Hapus"
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const { id } = removing;
          setRemoving(null);
          if (await data.deactivate(id)) forget(id);
        }}
      />
    </>
  );
}
