// shared/api/attachmentApi.js
// Lapisan API attachment iDempiere (bxservice REST).
//   GET    /models/{table}/{id}/attachments          -> daftar file
//   GET    /models/{table}/{id}/attachments/{name}   -> isi file (binary)
//   POST   /models/{table}/{id}/attachments          -> {name, data(base64)}
//   DELETE /models/{table}/{id}/attachments[/{name}] -> hapus
//
// CATATAN: tiga hal di bawah belum terverifikasi terhadap instance Anda.
// Semuanya sengaja dipusatkan di file ini supaya mudah disesuaikan:
//   1. jsonBody()          -> apakah idempiereApi menerima object atau string untuk body
//   2. responseType 'blob' -> cara idempiereApi mengembalikan binary
//   3. DELETE_MODE         -> apakah plugin mendukung hapus per file
import { idempiereApi } from "@/api/idempiereApi";

// 'single'  : DELETE .../attachments/{name}
// 'rebuild' : plugin hanya punya "hapus semua" -> unduh sisa file, hapus semua, upload ulang sisa file
const DELETE_MODE = "single";

// Jika idempiereApi Anda mengharapkan string, ganti jadi: ({ body: JSON.stringify(o) })
const jsonBody = (o) => ({ body: o });

const basePath = (table, id) => `/models/${String(table).toLowerCase()}/${id}/attachments`;

const toBase64 = (file) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
        reader.readAsDataURL(file);
    });

export async function listAttachments(table, id) {
    try {
        const res = await idempiereApi(basePath(table, id));
        const list = res?.attachments ?? res?.records ?? [];
        return list.map((a) => ({ name: a.name, contentType: a.contentType || "" }));
    } catch (err) {
        // Dokumen tanpa attachment bisa mengembalikan 404 -> anggap kosong
        if (/404|not found|no attachment/i.test(err?.message || "")) return [];
        throw err;
    }
}

export function fetchAttachmentBlob(table, id, file) {
    return idempiereApi(`${basePath(table, id)}/${encodeURIComponent(file.name)}`, {
        responseType: "blob",
    });
}

export async function uploadAttachment(table, id, file) {
    const data = await toBase64(file);
    return idempiereApi(basePath(table, id), {
        method: "POST",
        ...jsonBody({ name: file.name, data }),
    });
}

export async function deleteAttachment(table, id, file, allFiles = []) {
    if (DELETE_MODE === "single") {
        return idempiereApi(`${basePath(table, id)}/${encodeURIComponent(file.name)}`, {
            method: "DELETE",
        });
    }

    // 'rebuild': simpan dulu semua sisa file di memori SEBELUM menghapus apa pun
    const keep = allFiles.filter((f) => f.name !== file.name);
    const blobs = [];
    for (const f of keep) blobs.push({ f, blob: await fetchAttachmentBlob(table, id, f) });

    await idempiereApi(basePath(table, id), { method: "DELETE" });
    for (const { f, blob } of blobs) {
        await uploadAttachment(table, id, new File([blob], f.name, { type: f.contentType }));
    }
}
