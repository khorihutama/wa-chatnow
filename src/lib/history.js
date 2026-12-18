/**
 * Pengelola Riwayat Terakhir di localStorage (maksimal 5 tautan, 100% lokal di perangkat).
 */

export const HISTORY_STORAGE_KEY = "wa_chatnow_history_v1";
export const MAX_HISTORY_ITEMS = 5;

/**
 * Membaca daftar riwayat valid dari storage.
 * Aman bila storage tidak tersedia atau JSON rusak.
 *
 * @param {Storage | null | undefined} storage
 * @returns {Array<{ id: string, label: string, phone: string, url: string, templateLabel: string, createdAt: string }>}
 */
export function loadHistory(storage) {
  if (!storage || typeof storage.getItem !== "function") {
    return [];
  }
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item === "object" &&
          typeof item.url === "string" &&
          item.url.startsWith("https://wa.me/") &&
          typeof item.label === "string"
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch (_) {
    return [];
  }
}

/**
 * Menyimpan satu entri baru ke urutan teratas riwayat, menghapus duplikat URL
 * yang sama, dan membatasi jumlah maksimal 5 item.
 *
 * @param {Storage | null | undefined} storage
 * @param {{ label: string, phone: string, url: string, templateLabel?: string, createdAt?: string }} entry
 * @returns {Array<{ id: string, label: string, phone: string, url: string, templateLabel: string, createdAt: string }>}
 */
export function saveHistoryEntry(storage, entry) {
  if (!entry || typeof entry.url !== "string" || !entry.url.startsWith("https://wa.me/")) {
    return loadHistory(storage);
  }

  const nowISO = entry.createdAt || new Date().toISOString();
  const nextItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: String(entry.label || entry.phone || "").trim(),
    phone: String(entry.phone || "").trim(),
    url: entry.url,
    templateLabel: String(entry.templateLabel || "").trim(),
    createdAt: nowISO,
  };

  const existing = loadHistory(storage).filter((item) => item.url !== nextItem.url);
  const updated = [nextItem, ...existing].slice(0, MAX_HISTORY_ITEMS);

  if (storage && typeof storage.setItem === "function") {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
    } catch (_) {
      // Abaikan jika quota penuh atau mode privat memblokir penyimpanan.
    }
  }

  return updated;
}

/**
 * Menghapus seluruh riwayat dari storage.
 *
 * @param {Storage | null | undefined} storage
 * @returns {Array}
 */
export function clearHistory(storage) {
  if (storage && typeof storage.removeItem === "function") {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
    } catch (_) {
      // Abaikan kegagalan storage.
    }
  }
  return [];
}

/**
 * Memformat tanggal riwayat ringkas dalam Bahasa Indonesia.
 *
 * @param {string} isoString
 * @returns {string}
 */
export function formatHistoryDate(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
