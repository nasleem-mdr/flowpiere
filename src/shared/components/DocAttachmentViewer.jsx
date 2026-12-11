// shared/components/AttachmentModal.jsx
// Viewer lampiran (gambar & PDF bisa di-zoom) + tambah & hapus lampiran.
// Tombol "Tambah" membuka AttachmentUploadModal; "Hapus" meminta konfirmasi dulu.
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import DocAttachmentUpload from "./DocAttachmentUpload";
import "./DocAttachmentViewer.css";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const STEP = 0.25;
const clamp = (v) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v));

export const DocAttachmentIcon = ({ size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
);

// Upload REST memberi prefix timestamp 13 digit pada nama file — sembunyikan di UI.
export const displayName = (name = "") => name.replace(/^\d{13}-/, "");

function kindOf(file) {
    const type = (file?.contentType || "").toLowerCase();
    const ext = (file?.name || "").split(".").pop().toLowerCase();
    if (type.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"].includes(ext)) return "image";
    if (type === "application/pdf" || ext === "pdf") return "pdf";
    return "other";
}

export default function DocAttachmentViewer({
    open,
    title = "Lampiran",
    files = [],
    loading: listLoading = false,
    listError = null,
    fetchFile,
    onUpload,        // async (File[], onProgress) => [{name, ok}]
    onDelete,        // async (file) => void
    canEdit = true,
    onClose,
}) {
    const [index, setIndex] = useState(0);
    const [url, setUrl] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [uploadOpen, setUploadOpen] = useState(false);
    const [confirmFile, setConfirmFile] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [actionError, setActionError] = useState(null);
    const [selectName, setSelectName] = useState(null);
    const stageRef = useRef(null);
    const dragRef = useRef(null);

    const file = files[index] || null;
    const fileKey = file ? file.name : null;
    const kind = kindOf(file);
    const subDialogOpen = uploadOpen || !!confirmFile;

    const resetView = useCallback(() => { setZoom(1); setOffset({ x: 0, y: 0 }); }, []);
    const zoomIn = useCallback(() => setZoom((z) => clamp(z + STEP)), []);
    const zoomOut = useCallback(() => setZoom((z) => clamp(z - STEP)), []);

    // Reset hanya saat modal dibuka (bukan tiap daftar berubah, agar posisi tidak loncat)
    useEffect(() => {
        if (open) { setIndex(0); setActionError(null); setUploadOpen(false); setConfirmFile(null); }
    }, [open]);

    // Setelah upload: lompat ke file baru. Setelah hapus: jaga index tetap valid.
    useEffect(() => {
        if (selectName) {
            // Nama di server diberi prefix timestamp -> cocokkan lewat nama tampilan, ambil yang terbaru
            let i = -1;
            files.forEach((f, k) => { if (displayName(f.name) === selectName) i = k; });
            if (i >= 0) setIndex(i);
            setSelectName(null);
        } else if (index > 0 && index >= files.length) {
            setIndex(Math.max(0, files.length - 1));
        }
    }, [files, selectName, index]);

    // Muat file aktif -> object URL (dibersihkan saat ganti file / tutup)
    useEffect(() => {
        if (!open || !fileKey) { setUrl(null); return undefined; }
        let cancelled = false;
        let objectUrl = null;
        setLoading(true);
        setError(null);
        setUrl(null);
        resetView();
        fetchFile(file)
            .then((blob) => {
                if (cancelled) return;
                objectUrl = URL.createObjectURL(blob);
                setUrl(objectUrl);
            })
            .catch((err) => { if (!cancelled) setError(err.message || "Gagal memuat file."); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, fileKey, fetchFile, resetView]);

    // Keyboard: Esc tutup, +/- zoom, 0 reset (dinonaktifkan saat sub-dialog terbuka)
    useEffect(() => {
        if (!open || subDialogOpen) return undefined;
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "+" || e.key === "=") zoomIn();
            else if (e.key === "-") zoomOut();
            else if (e.key === "0") resetView();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, subDialogOpen, onClose, zoomIn, zoomOut, resetView]);

    // Scroll mouse = zoom (listener native supaya bisa preventDefault)
    useEffect(() => {
        const el = stageRef.current;
        if (!open || !el || kind !== "image") return undefined;
        const onWheel = (e) => {
            e.preventDefault();
            setZoom((z) => clamp(z + (e.deltaY < 0 ? STEP : -STEP)));
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [open, kind, url]);

    // Drag untuk geser gambar
    const onPointerDown = (e) => {
        if (kind !== "image" || zoom <= 1) return;
        dragRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e) => {
        if (!dragRef.current) return;
        setOffset({ x: e.clientX - dragRef.current.x, y: e.clientY - dragRef.current.y });
    };
    const onPointerUp = () => { dragRef.current = null; };

    const handleUpload = async (fileList, onProgress) => {
        const results = await onUpload(fileList, onProgress);
        const firstOk = results.find((r) => r.ok);
        if (firstOk) setSelectName(firstOk.name);
        return results;
    };

    const handleDelete = async () => {
        if (!confirmFile) return;
        setDeleting(true);
        setActionError(null);
        try {
            await onDelete(confirmFile);
            setConfirmFile(null);
        } catch (err) {
            setActionError(err.message || "Gagal menghapus lampiran.");
            setConfirmFile(null);
        } finally {
            setDeleting(false);
        }
    };

    if (!open) return null;

    const pct = Math.round(zoom * 100);
    const canZoom = kind === "image" || kind === "pdf";
    const isEmpty = !listLoading && files.length === 0;

    return createPortal(
        <>
            <div className="atm-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
                <div className="atm" onClick={(e) => e.stopPropagation()}>
                    <div className="atm__bar">
                        <strong className="atm__title">{title} ({files.length})</strong>

                        {canZoom && file && (
                            <div className="atm__zoom">
                                <button type="button" className="atm-iconbtn" onClick={zoomOut} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">−</button>
                                <button type="button" className="atm__pct" onClick={resetView} title="Reset zoom">{pct}%</button>
                                <button type="button" className="atm-iconbtn" onClick={zoomIn} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">+</button>
                            </div>
                        )}

                        {file && url && (
                            <a className="atm-btn atm-btn--ghost" href={url} download={displayName(file?.name)}>⬇ Unduh</a>
                        )}
                        {canEdit && (
                            <button type="button" className="atm-btn atm-btn--primary" onClick={() => setUploadOpen(true)}>＋ Tambah</button>
                        )}
                        {canEdit && file && (
                            <button type="button" className="atm-btn atm-btn--danger" onClick={() => setConfirmFile(file)} disabled={deleting}>🗑 Hapus</button>
                        )}
                        <button type="button" className="atm-iconbtn" onClick={onClose} aria-label="Tutup">✕</button>
                    </div>

                    {actionError && <div className="atm__alert" role="alert">{actionError}</div>}

                    {files.length > 1 && (
                        <div className="atm__tabs">
                            {files.map((f, i) => (
                                <button
                                    key={f.name}
                                    type="button"
                                    className={`atm__tab ${i === index ? "atm__tab--active" : ""}`}
                                    onClick={() => setIndex(i)}
                                    title={displayName(f.name)}
                                >
                                    {displayName(f.name)}
                                </button>
                            ))}
                        </div>
                    )}

                    <div
                        ref={stageRef}
                        className={`atm__stage ${kind === "image" && zoom > 1 ? "atm__stage--grab" : ""}`}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    >
                        {listLoading && <div className="atm__state">Memuat daftar lampiran…</div>}
                        {listError && <div className="atm__state atm__state--error">{listError}</div>}
                        {isEmpty && !listError && (
                            <div className="atm__state">
                                Belum ada lampiran.
                                {canEdit && <><br /><button type="button" className="atm-btn atm-btn--primary" style={{ marginTop: 12 }} onClick={() => setUploadOpen(true)}>＋ Tambah lampiran</button></>}
                            </div>
                        )}

                        {file && loading && <div className="atm__state">Memuat {displayName(file.name)}…</div>}
                        {file && error && <div className="atm__state atm__state--error">{error}</div>}

                        {file && url && kind === "image" && (
                            <img
                                src={url}
                                alt={displayName(file.name)}
                                draggable={false}
                                className="atm__img"
                                style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
                            />
                        )}

                        {file && url && kind === "pdf" && (
                            // key={zoom} memaksa reload iframe agar parameter #zoom diterapkan
                            <iframe key={zoom} title={displayName(file.name)} className="atm__pdf" src={`${url}#zoom=${pct}`} />
                        )}

                        {file && url && kind === "other" && (
                            <div className="atm__state">
                                Pratinjau tidak tersedia untuk file ini.<br />
                                <a href={url} download={displayName(file.name)}>Unduh {displayName(file.name)}</a>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <DocAttachmentUpload
                open={uploadOpen}
                existingNames={files.map((f) => f.name)}
                onSubmit={handleUpload}
                onClose={() => setUploadOpen(false)}
            />

            {confirmFile && (
                <div className="atm-overlay atm-overlay--top" onClick={() => !deleting && setConfirmFile(null)} role="alertdialog" aria-modal="true" aria-label="Konfirmasi hapus">
                    <div className="atm-dialog atm-dialog--sm" onClick={(e) => e.stopPropagation()}>
                        <div className="atm-dialog__head"><strong>Hapus lampiran?</strong></div>
                        <p className="atm-dialog__text">
                            <b>{displayName(confirmFile.name)}</b> akan dihapus dari dokumen ini. Tindakan ini tidak bisa dibatalkan.
                        </p>
                        <div className="atm-dialog__foot">
                            <button type="button" className="atm-btn atm-btn--ghost" onClick={() => setConfirmFile(null)} disabled={deleting}>Batal</button>
                            <button type="button" className="atm-btn atm-btn--danger-solid" onClick={handleDelete} disabled={deleting}>
                                {deleting ? "Menghapus…" : "Hapus"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>,
        document.body
    );
}