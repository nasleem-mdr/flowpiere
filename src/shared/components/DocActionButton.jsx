import React, { useState } from "react";
import DocActionModal from "./DocActionModal";
import { getAvailableActions } from "@/shared/docAction/docActionConfig";
import { VoidIcon } from "@/shared/components/icon";
import "@/css/DocActionButton.css";

/**
 * Tombol Close/Void generik.
 * items: [{ id, documentNo, status }] — satu dokumen (tombol per baris) atau banyak (aksi massal).
 *
 * icon  : elemen React (default <VoidIcon />) atau string emoji, selalu tampil
 * label : teks, disembunyikan lewat CSS di mobile
 * badge : angka kecil di pojok ikon (tampil hanya di mobile)
 * bare  : true = tanpa latar/border, ikon saja
 */
export default function DocActionButton({
  tableName,
  items = [],
  icon = <VoidIcon color="#ff5252" size="14" />,
  label = "Close / Void",
  badge,
  bare = false,
  onDone,
  style,
}) {
  const [open, setOpen] = useState(false);
  const eligible = items.filter((i) => getAvailableActions(tableName, i.status).length > 0);
  const disabled = eligible.length === 0;

  // Pakai satu properti latar saja supaya tidak bentrok shorthand vs non-shorthand
  const { background, backgroundColor, ...restStyle } = style || {};
  const bg = bare ? "transparent" : disabled ? "#ccc" : (backgroundColor ?? background);

  // Mode bare (mobile) tidak punya label, jadi aria-label diambil dari title
  const ariaLabel = typeof label === "string" && label ? label : "Close / Void";

  return (
    <>
      <button
        type="button"
        className={`doc-action-btn${bare ? " bare" : ""}`}
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label={ariaLabel}
        title={disabled ? "Tidak ada aksi Close/Void untuk status dokumen ini" : "Close / Void dokumen"}
        style={{
          ...restStyle,
          background: bg,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <span className="doc-action-icon" aria-hidden="true">{icon}</span>
        {label && <span className="doc-action-label">{label}</span>}
        {badge !== undefined && <span className="doc-action-badge" aria-hidden="true">{badge}</span>}
      </button>
      {open && (
        <DocActionModal
          tableName={tableName}
          items={items}
          onClose={() => setOpen(false)}
          onDone={onDone}
        />
      )}
    </>
  );
}