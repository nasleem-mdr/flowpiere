// shared/api/docAttachmentApi.js
// Lapisan API untuk DocAttachmentViewer. Memakai helper yang SUDAH ada di idempiereApi.jsx:
//   getAttachments, idempiereBlob, uploadAttachment, deleteAllAttachments
//
// Fakta dari idempiereApi.jsx:
//   - GET   .../attachments/{name}  -> binary (WAJIB lewat idempiereBlob, idempiereApi membacanya sebagai teks)
//   - POST  .../attachments         -> add/update BY NAME; uploadAttachment() menambah prefix timestamp 13 digit
//   - DELETE .../attachments        -> hapus SEMUA (tidak ada hapus satuan)
import {
    idempiereApi,
    getAttachments,
    idempiereBlob,
    deleteAllAttachments,
    uploadAttachment as uploadWithPrefix,
} from "@/api/idempiereApi";

const basePath = (table, id) => `/models/${String(table).toLowerCase()}/${id}/attachments`;

export const listAttachments = async (table, id) => {
    const list = await getAttachments(table, id);
    return list.map((a) => ({ name: a.name, contentType: a.contentType || "" }));
};

// Paksa MIME dari metadata agar PDF/gambar tampil benar (bukan octet-stream)
export async function fetchAttachmentBlob(table, id, file) {
    const raw = await idempiereBlob(`${basePath(table, id)}/${encodeURIComponent(file.name)}`);
    return file.contentType && raw.type !== file.contentType
        ? new Blob([raw], { type: file.contentType })
        : raw;
}

// Upload file baru (nama diberi prefix timestamp oleh uploadAttachment)
export const uploadAttachment = (table, id, file) => uploadWithPrefix(table, id, file);

const toBase64 = (blob) =>
    new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || "").split(",")[1] || "");
        r.onerror = () => reject(new Error("Gagal membaca file."));
        r.readAsDataURL(blob);
    });

// Upload ulang dengan nama PERSIS (tanpa prefix baru) — khusus untuk memulihkan file sisa
async function restoreAttachment(table, id, name, blob) {
    return idempiereApi(basePath(table, id), {
        method: "POST",
        body: JSON.stringify({ name, data: await toBase64(blob) }),
    });
}

// Hapus SATU file. REST hanya punya "hapus semua", jadi:
//   1) unduh semua file sisa ke memori  (kalau ini gagal, belum ada yang terhapus)
//   2) hapus semua attachment record
//   3) upload ulang file sisa dengan nama yang sama
export async function deleteAttachment(table, id, file, allFiles = []) {
    const keep = allFiles.filter((f) => f.name !== file.name);
    const saved = [];
    for (const f of keep) saved.push({ f, blob: await fetchAttachmentBlob(table, id, f) });

    await deleteAllAttachments(table, id);

    const failed = [];
    for (const { f, blob } of saved) {
        try {
            await restoreAttachment(table, id, f.name, blob);
        } catch {
            failed.push(f.name);
        }
    }
    if (failed.length) {
        throw new Error(
            `File dihapus, tetapi ${failed.length} lampiran lain gagal dikembalikan: ${failed.join(", ")}. Unggah ulang file tersebut.`
        );
    }
}