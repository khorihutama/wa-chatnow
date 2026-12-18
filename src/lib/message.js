/**
 * Template pesan UMKM Indonesia, formatter mini (*tebal* / _miring_ / ~coret~),
 * serta parser token aman untuk pratinjau gelembung chat WhatsApp (tanpa innerHTML).
 */

export const MESSAGE_TEMPLATES = Object.freeze([
  Object.freeze({
    id: "kosong",
    label: "Kosong",
    text: "",
  }),
  Object.freeze({
    id: "order",
    label: "Order Barang",
    text:
      "Halo Kak, saya mau *order*:\n" +
      "Nama: \n" +
      "Pesanan: \n" +
      "Jumlah: \n" +
      "Kecamatan: ",
  }),
  Object.freeze({
    id: "tanya",
    label: "Tanya Harga",
    text:
      "Halo Kak, mau tanya harga & stok produk ini:\n" +
      "Produk: \n" +
      "Varian/Ukuran: \n" +
      "Apakah masih ready?",
  }),
  Object.freeze({
    id: "booking",
    label: "Booking Jasa",
    text:
      "Halo Kak, saya mau *booking jasa*:\n" +
      "Nama: \n" +
      "Layanan: \n" +
      "Tanggal & Jam: \n" +
      "Kecamatan: ",
  }),
  Object.freeze({
    id: "komplain",
    label: "Komplain",
    text:
      "Halo Kak, saya mau sampaikan *kendala pesanan*:\n" +
      "Nama: \n" +
      "No. Pesanan/Tanggal: \n" +
      "Kendala: \n" +
      "Mohon bantuannya ya Kak.",
  }),
]);

const FORMAT_MAP = Object.freeze({
  bold: { marker: "*", placeholder: "teks tebal" },
  italic: { marker: "_", placeholder: "teks miring" },
  strike: { marker: "~", placeholder: "teks coret" },
});

/**
 * Mencari template berdasarkan ID.
 *
 * @param {string} id
 */
export function getTemplateById(id) {
  return MESSAGE_TEMPLATES.find((tpl) => tpl.id === id) || MESSAGE_TEMPLATES[0];
}

/**
 * Menyisipkan atau melepas format WhatsApp (*tebal*, _miring_, ~coret~)
 * pada rentang seleksi textarea, atau menyisipkan placeholder bila tidak ada teks terpilih.
 *
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {"bold" | "italic" | "strike"} style
 * @returns {{ text: string, selectionStart: number, selectionEnd: number }}
 */
export function applyWaFormat(text, start, end, style) {
  const spec = FORMAT_MAP[style];
  const src = String(text || "");
  if (!spec) {
    return { text: src, selectionStart: start, selectionEnd: end };
  }

  const safeStart = Math.max(0, Math.min(Number(start) || 0, src.length));
  const safeEnd = Math.max(safeStart, Math.min(Number(end) || safeStart, src.length));
  const { marker, placeholder } = spec;

  if (safeStart === safeEnd) {
    const inserted = `${marker}${placeholder}${marker}`;
    const nextText = src.slice(0, safeStart) + inserted + src.slice(safeEnd);
    return {
      text: nextText,
      selectionStart: safeStart + marker.length,
      selectionEnd: safeStart + marker.length + placeholder.length,
    };
  }

  const rawSelection = src.slice(safeStart, safeEnd);
  const leadingSpaces = rawSelection.match(/^\s*/)[0];
  const trailingSpaces = rawSelection.match(/\s*$/)[0];
  const core = rawSelection.slice(
    leadingSpaces.length,
    rawSelection.length - trailingSpaces.length
  );

  if (!core) {
    const inserted = `${marker}${placeholder}${marker}`;
    const nextText = src.slice(0, safeStart) + inserted + src.slice(safeEnd);
    return {
      text: nextText,
      selectionStart: safeStart + marker.length,
      selectionEnd: safeStart + marker.length + placeholder.length,
    };
  }

  const coreStart = safeStart + leadingSpaces.length;
  const coreEnd = safeEnd - trailingSpaces.length;

  // Toggle lepas format jika seleksi sudah dibungkus penanda yang sama
  if (
    core.length > marker.length * 2 &&
    core.startsWith(marker) &&
    core.endsWith(marker)
  ) {
    const unwrapped = core.slice(marker.length, core.length - marker.length);
    const nextText = src.slice(0, coreStart) + unwrapped + src.slice(coreEnd);
    return {
      text: nextText,
      selectionStart: coreStart,
      selectionEnd: coreStart + unwrapped.length,
    };
  }

  if (
    coreStart >= marker.length &&
    coreEnd + marker.length <= src.length &&
    src.slice(coreStart - marker.length, coreStart) === marker &&
    src.slice(coreEnd, coreEnd + marker.length) === marker
  ) {
    const nextText =
      src.slice(0, coreStart - marker.length) +
      core +
      src.slice(coreEnd + marker.length);
    return {
      text: nextText,
      selectionStart: coreStart - marker.length,
      selectionEnd: coreStart - marker.length + core.length,
    };
  }

  const wrapped = `${marker}${core}${marker}`;
  const nextText = src.slice(0, coreStart) + wrapped + src.slice(coreEnd);
  return {
    text: nextText,
    selectionStart: coreStart + marker.length,
    selectionEnd: coreStart + marker.length + core.length,
  };
}

const INLINE_TOKEN_RE = /(\*[^\s*](?:[^*\n]*?[^\s*])?\*|_[^\s_](?:[^_\n]*?[^\s_])?_|~[^\s~](?:[^~\n]*?[^\s~])?~)/g;

/**
 * Memecah satu baris teks menjadi segmen terformat WhatsApp secara aman.
 *
 * @param {string} line
 * @returns {Array<{ type: "text" | "bold" | "italic" | "strike", value: string }>}
 */
export function parseWaFormattedLine(line) {
  const src = String(line || "");
  if (!src) {
    return [];
  }

  const segments = [];
  let cursor = 0;
  INLINE_TOKEN_RE.lastIndex = 0;

  let match;
  while ((match = INLINE_TOKEN_RE.exec(src)) !== null) {
    if (match.index > cursor) {
      segments.push({ type: "text", value: src.slice(cursor, match.index) });
    }
    const token = match[0];
    const ch = token[0];
    const inner = token.slice(1, -1);
    const type = ch === "*" ? "bold" : ch === "_" ? "italic" : "strike";
    segments.push({ type, value: inner });
    cursor = match.index + token.length;
  }

  if (cursor < src.length) {
    segments.push({ type: "text", value: src.slice(cursor) });
  }

  return segments;
}

/**
 * Memecah pesan multi-baris menjadi larik baris berisi segmen format WA.
 *
 * @param {string} text
 * @returns {Array<Array<{ type: "text" | "bold" | "italic" | "strike", value: string }>>}
 */
export function parseWaFormattedLines(text) {
  const normalized = String(text || "").replace(/\r\n?/g, "\n");
  return normalized.split("\n").map((line) => parseWaFormattedLine(line));
}
