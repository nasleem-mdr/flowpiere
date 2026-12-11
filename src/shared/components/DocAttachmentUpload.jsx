// shared/components/AttachmentUploadModal.jsx
// Modal upload lampiran: pilih / drag-drop banyak file, validasi, status per file.
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import "./DocAttachmentViewer.css";

const MAX_MB = 20;
const MAX_BYTES = MAX_MB * 1024 * 1024;

const fmtSize = (n) =>
    n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

let seq = 0;

export default function DocAttachmentUpload({ open, existingNames = [], onSubmit, onClose }) {
    const [items, setItems] = useState([]); // {id, file, status, message}
    const [busy, setBusy] = useState(false);
    const [dragging, setDragging] = useState(false);
    const inputRef = useRef(null);

    useEffect(() => {
        if (open) { setItems([]); setBusy(false); setDragging(false); }
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === "Escape" && !busy) onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, busy, onClose]);

    const addFiles = useCallback((fileList) => {
        const incoming = Array.from(fileList || []);
        if (!incoming.length) return;
        setItems((prev) => {
            const taken = new Set([...existingNames, ...prev.map((p) => p.file.name)]);
            const next = incoming.map((file) => {
                let status = "ready";
                let message = "";
                if (file.size > MAX_BYTES) { status = "invalid"; message = `Melebihi ${MAX_MB} MB`; }
                else if (file.size === 0) { status = "invalid"; message = "File kosong"; }
                else if (taken.has(file.name)) { status = "invalid"; message = "Nama file sudah ada"; }
                taken.add(file.name);
                return { id: ++seq, file, status, message };
            });
            return [...prev, ...next];
        });
    }, [existingNames]);

    const removeItem = (id) => setItems((prev) => prev.filter((p) => p.id !== id));

    const onDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        if (!busy) addFiles(e.dataTransfer.files);
    };

    const readyItems = items.filter((i) => i.status === "ready" || i.status === "error");

    const submit = async () => {
        if (!readyItems.length || busy) return;
        setBusy(true);
        const queue = readyItems;
        const patch = (idx, status, message = "") =>
            setItems((prev) => prev.map((p) => (p.id === queue[idx].id ? { ...p, status, message } : p)));

        const results = await onSubmit(queue.map((q) => q.file), patch);
        setBusy(false);

        if (results.every((r) => r.ok)) onClose();
        // Jika ada yang gagal: file sukses dibuang dari antrean, yang gagal tetap tampil untuk dicoba lagi
        else setItems((prev) => prev.filter((p) => p.status !== "done"));
    };

    if (!open) return null;

    return createPortal(
        <div className="atm-overlay atm-overlay--top" onClick={() => !busy && onClose()} role="dialog" aria-modal="true" aria-label="Unggah lampiran">
            <div className="atm-dialog" onClick={(e) => e.stopPropagation()}>
                <div className="atm-dialog__head">
                    <strong>Unggah lampiran</strong>
                    <button type="button" className="atm-iconbtn" onClick={onClose} disabled={busy} aria-label="Tutup">✕</button>
                </div>

                <div
                    className={`atm-drop ${dragging ? "atm-drop--active" : ""}`}
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    onClick={() => !busy && inputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}
                >
                    <div className="atm-drop__main">Tarik file ke sini, atau klik untuk memilih</div>
                    <div className="atm-drop__sub">Boleh lebih dari satu file. Maksimal {MAX_MB} MB per file.</div>
                    <input
                        ref={inputRef}
                        type="file"
                        multiple
                        hidden
                        onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
                    />
                </div>

                {items.length > 0 && (
                    <ul className="atm-queue">
                        {items.map((it) => (
                            <li key={it.id} className={`atm-queue__item atm-queue__item--${it.status}`}>
                                <div className="atm-queue__name" title={it.file.name}>{it.file.name}</div>
                                <div className="atm-queue__meta">
                                    {fmtSize(it.file.size)}
                                    {it.status === "uploading" && " · Mengunggah…"}
                                    {it.status === "done" && " · Selesai"}
                                    {(it.status === "invalid" || it.status === "error") && ` · ${it.message}`}
                                </div>
                                {!busy && it.status !== "done" && (
                                    <button type="button" className="atm-iconbtn" onClick={() => removeItem(it.id)} aria-label={`Hapus ${it.file.name} dari antrean`}>✕</button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}

                <div className="atm-dialog__foot">
                    <button type="button" className="atm-btn atm-btn--ghost" onClick={onClose} disabled={busy}>Batal</button>
                    <button type="button" className="atm-btn atm-btn--primary" onClick={submit} disabled={busy || !readyItems.length}>
                        {busy ? "Mengunggah…" : `Unggah${readyItems.length ? ` (${readyItems.length})` : ""}`}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
