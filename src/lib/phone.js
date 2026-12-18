/**
 * Modul normalisasi, validasi, format, dan pembentuk tautan resmi wa.me
 * untuk nomor WhatsApp Indonesia (+62).
 */

const MIN_LOCAL_DIGITS = 9;
const MAX_LOCAL_DIGITS = 13; // Total maks 15 digit termasuk kode negara 62 (E.164)

/**
 * Mengubah untaian digit mentah menjadi format normalisasi Indonesia "62...".
 * Menangani awalan: +62, 0062, 620, 62, 0, dan langsung 8.../kode area.
 *
 * @param {string} rawDigits
 * @returns {string}
 */
function normalizeRawDigits(rawDigits) {
  const digits = String(rawDigits || "").replace(/\D/g, "");
  if (!digits) {
    return "";
  }

  let local = digits;
  if (local.startsWith("0062")) {
    local = local.slice(4);
  } else if (local.startsWith("62")) {
    local = local.slice(2);
  } else if (local.startsWith("0")) {
    local = local.slice(1);
  }

  // Tangani kesalahan umum "+62 0812..." -> buang angka 0 di depan lokal
  while (local.startsWith("0")) {
    local = local.slice(1);
  }

  if (!local) {
    return "";
  }
  return `62${local}`;
}

/**
 * Mengekstrak kandidat nomor telepon dari teks campur (mis. salinan chat WA)
 * sambil memutus token di karakter query/fragmen (&, ?, #, =).
 *
 * @param {string} input
 * @returns {string[]}
 */
export function extractPhoneCandidates(input) {
  const text = String(input || "");
  if (!text.trim()) {
    return [];
  }

  // Ambil segmen yang tampak seperti nomor telepon (mengabaikan angka pendek seperti "2 pcs" atau "jam 17")
  const matches = text.match(/\+?\d[\d\s.\-()]{5,24}\d|\+?\d{6,20}/g);
  if (matches && matches.length > 0) {
    return matches
      .map((m) => m.replace(/\D/g, ""))
      .filter((d) => d.length > 0);
  }

  // Fallback untuk input pendek saat user baru mulai mengetik (mis. "0812")
  const fallback = text.replace(/\D/g, "");
  return fallback ? [fallback] : [];
}

/**
 * Memformat nomor ternormalisasi "62..." menjadi tampilan nyaman dibaca
 * ala nomor Indonesia, mis. "+62 812-3456-7890".
 *
 * @param {string} normalizedDigits
 * @returns {string}
 */
export function formatIndonesianPhone(normalizedDigits) {
  const digits = String(normalizedDigits || "").replace(/\D/g, "");
  if (!digits.startsWith("62") || digits.length <= 2) {
    return "";
  }

  const local = digits.slice(2);
  if (local.length <= 3) {
    return `+62 ${local}`;
  }
  if (local.length <= 6) {
    return `+62 ${local.slice(0, 3)}-${local.slice(3)}`;
  }
  if (local.length === 9) {
    return `+62 ${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
  }
  if (local.length === 10) {
    return `+62 ${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
  }
  if (local.length === 11) {
    return `+62 ${local.slice(0, 3)}-${local.slice(3, 7)}-${local.slice(7)}`;
  }
  if (local.length === 12) {
    return `+62 ${local.slice(0, 3)}-${local.slice(3, 7)}-${local.slice(7)}`;
  }
  return `+62 ${local.slice(0, 3)}-${local.slice(3, 7)}-${local.slice(7, 11)}-${local.slice(11)}`;
}

/**
 * Mem-parse dan memvalidasi input nomor WhatsApp Indonesia (baik nomor murni
 * maupun salinan teks campur).
 *
 * @param {string} rawInput
 * @returns {{
 *   valid: boolean,
 *   status: "empty" | "invalid" | "too_short" | "too_long" | "valid",
 *   digits: string,
 *   localDigits: string,
 *   formatted: string,
 *   message: string
 * }}
 */
export function parseIndonesianPhone(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return {
      valid: false,
      status: "empty",
      digits: "",
      localDigits: "",
      formatted: "",
      message: "Masukkan nomor WhatsApp tujuan (contoh: 0812-3456-7890).",
    };
  }

  const candidates = extractPhoneCandidates(raw);
  if (candidates.length === 0) {
    return {
      valid: false,
      status: "invalid",
      digits: "",
      localDigits: "",
      formatted: "",
      message: "Nomor telepon tidak ditemukan. Ketik atau tempel angka nomor WA.",
    };
  }

  let bestFallback = null;

  for (const cand of candidates) {
    const normalized = normalizeRawDigits(cand);
    if (!normalized) {
      continue;
    }
    const local = normalized.slice(2);

    if (local.length >= MIN_LOCAL_DIGITS && local.length <= MAX_LOCAL_DIGITS) {
      const formatted = formatIndonesianPhone(normalized);
      return {
        valid: true,
        status: "valid",
        digits: normalized,
        localDigits: local,
        formatted,
        message: `Terbaca: ${formatted}`,
      };
    }

    if (!bestFallback || local.length > bestFallback.local.length) {
      bestFallback = { normalized, local };
    }
  }

  if (!bestFallback) {
    return {
      valid: false,
      status: "invalid",
      digits: "",
      localDigits: "",
      formatted: "",
      message: "Format nomor belum valid. Masukkan minimal 9 digit setelah +62.",
    };
  }

  const formatted = formatIndonesianPhone(bestFallback.normalized);
  if (bestFallback.local.length < MIN_LOCAL_DIGITS) {
    return {
      valid: false,
      status: "too_short",
      digits: bestFallback.normalized,
      localDigits: bestFallback.local,
      formatted,
      message: `Nomor kurang panjang (${bestFallback.local.length} digit setelah +62, minimal ${MIN_LOCAL_DIGITS} digit).`,
    };
  }

  return {
    valid: false,
    status: "too_long",
    digits: bestFallback.normalized,
    localDigits: bestFallback.local,
    formatted,
    message: `Nomor terlalu panjang (${bestFallback.local.length} digit setelah +62, maksimal ${MAX_LOCAL_DIGITS} digit).`,
  };
}

/**
 * Membentuk URL resmi Click-to-Chat WhatsApp (https://wa.me/<digit>[?text=...]).
 * Menolak nomor yang tidak strictly 62 + 9..13 digit agar kebal injeksi parameter.
 *
 * @param {string} normalizedDigits
 * @param {string} [message]
 * @returns {string}
 */
export function buildWaLink(normalizedDigits, message = "") {
  const digits = String(normalizedDigits || "");
  if (!/^62\d{9,13}$/.test(digits)) {
    return "";
  }

  const normalizedMessage = String(message || "").replace(/\r\n?/g, "\n");
  if (!normalizedMessage.trim()) {
    return `https://wa.me/${digits}`;
  }

  return `https://wa.me/${digits}?text=${encodeURIComponent(normalizedMessage)}`;
}
