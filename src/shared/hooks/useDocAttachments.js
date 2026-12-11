// shared/hooks/useDocAttachments.js
// State + aksi attachment untuk satu record. Reusable untuk List lain
// (mis. useDocAttachments("M_Requisition", id, open)).
import { useState, useEffect, useCallback } from "react";
import {
    listAttachments,
    fetchAttachmentBlob,
    uploadAttachment,
    deleteAttachment,
} from "@/shared/api/docAttachmentApi";

export function useDocAttachments(tableName, recordId, open) {
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const reload = useCallback(async () => {
        if (!recordId) return [];
        setLoading(true);
        setError(null);
        try {
            const list = await listAttachments(tableName, recordId);
            setFiles(list);
            return list;
        } catch (err) {
            setError(err.message || "Gagal memuat daftar lampiran.");
            return [];
        } finally {
            setLoading(false);
        }
    }, [tableName, recordId]);

    useEffect(() => {
        if (open && recordId) reload();
        else setFiles([]);
    }, [open, recordId, reload]);

    // Stabil agar efek pemuat file di modal tidak berulang
    const fetchFile = useCallback(
        (file) => fetchAttachmentBlob(tableName, recordId, file),
        [tableName, recordId]
    );

    // Upload SEKUENSIAL: upload paralel ke dokumen yang belum punya attachment
    // berisiko membuat beberapa record AD_Attachment sekaligus.
    // onProgress(index, 'uploading' | 'done' | 'error', message)
    const upload = useCallback(
        async (fileList, onProgress) => {
            const results = [];
            for (let i = 0; i < fileList.length; i += 1) {
                onProgress?.(i, "uploading");
                try {
                    await uploadAttachment(tableName, recordId, fileList[i]);
                    results.push({ name: fileList[i].name, ok: true });
                    onProgress?.(i, "done");
                } catch (err) {
                    results.push({ name: fileList[i].name, ok: false });
                    onProgress?.(i, "error", err.message || "Gagal mengunggah.");
                }
            }
            await reload();
            return results;
        },
        [tableName, recordId, reload]
    );

    const remove = useCallback(
        async (file) => {
            await deleteAttachment(tableName, recordId, file, files);
            await reload();
        },
        [tableName, recordId, files, reload]
    );

    return { files, loading, error, reload, fetchFile, upload, remove };
}
