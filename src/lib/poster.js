import { encodeQR } from "./qrcode.js";

/**
 * Merender kartu poster/stiker QR WhatsApp siap cetak ke elemen Canvas HTML
 * tanpa watermark, tajam untuk dicetak di kasir, meja, atau kemasan UMKM.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   url: string,
 *   storeName?: string,
 *   ctaTitle?: string,
 *   phoneLabel?: string,
 *   showPhone?: boolean
 * }} options
 */
export function renderQrPoster(canvas, options) {
  const {
    url,
    storeName = "",
    ctaTitle = "Scan untuk Pesan / Komplain via WA",
    phoneLabel = "",
    showPhone = true,
  } = options || {};

  const qr = encodeQR(url);

  const width = 1080;
  const height = 1350;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia.");
  }

  // Latar kertas putih bersih siap cetak
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Garis tepi potong halus untuk panduan gunting stiker
  ctx.strokeStyle = "#D6D1C4";
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 42);
  ctx.stroke();

  // Pita aksen hijau toko di bagian atas kartu
  ctx.save();
  drawRoundedRect(ctx, 38, 38, width - 76, height - 76, 40);
  ctx.clip();
  ctx.fillStyle = "#146C43";
  ctx.fillRect(38, 38, width - 76, 26);
  ctx.restore();

  const cleanStore = String(storeName || "").trim();
  const cleanTitle = String(ctaTitle || "").trim() || "Scan untuk Pesan / Komplain via WA";
  const cleanPhone = showPhone ? String(phoneLabel || "").trim() : "";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let cursorY = 148;
  if (cleanStore) {
    ctx.fillStyle = "#146C43";
    ctx.font = '700 48px "Segoe UI", system-ui, -apple-system, sans-serif';
    const storeLines = wrapCanvasText(ctx, cleanStore, width - 180, 2);
    for (const line of storeLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += 58;
    }
    cursorY += 12;
  } else {
    cursorY = 160;
  }

  // Judul / ajakan singkat
  ctx.fillStyle = "#1B2420";
  ctx.font = '700 42px "Segoe UI", system-ui, -apple-system, sans-serif';
  const titleLines = wrapCanvasText(ctx, cleanTitle, width - 180, 2);
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 54;
  }

  // Bingkai area QR dengan quiet zone yang lega (>= 4 modul)
  const qrFrameSize = 680;
  const qrFrameX = Math.round((width - qrFrameSize) / 2);
  const qrFrameY = Math.max(cursorY + 36, 320);

  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E4DFD3";
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 28);
  ctx.fill();
  ctx.stroke();

  const quietModules = 4;
  const totalModules = qr.size + quietModules * 2;
  const innerPad = 30;
  const availablePx = qrFrameSize - innerPad * 2;
  const modulePx = Math.floor(availablePx / totalModules);
  const qrPixelSize = modulePx * totalModules;
  const qrOriginX = qrFrameX + Math.round((qrFrameSize - qrPixelSize) / 2);
  const qrOriginY = qrFrameY + Math.round((qrFrameSize - qrPixelSize) / 2);

  // Pastikan latar belakang QR putih murni
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(qrOriginX, qrOriginY, qrPixelSize, qrPixelSize);

  // Gambar modul QR tajam (koordinat bulat, tanpa anti-alias kabur)
  ctx.fillStyle = "#111613";
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.modules[y][x]) {
        ctx.fillRect(
          qrOriginX + (x + quietModules) * modulePx,
          qrOriginY + (y + quietModules) * modulePx,
          modulePx,
          modulePx
        );
      }
    }
  }

  // Footer kartu: nomor cadangan opsional + instruksi kamera
  let footerY = qrFrameY + qrFrameSize + 72;
  if (cleanPhone) {
    ctx.fillStyle = "#1B2420";
    ctx.font = '700 44px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(cleanPhone, width / 2, footerY);
    footerY += 54;
  }

  ctx.fillStyle = "#526058";
  ctx.font = '500 30px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillText("Arahkan kamera HP untuk langsung chat WhatsApp", width / 2, footerY);

  return qr;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(" ");
        lines.push(truncateCanvasLine(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateCanvasLine(ctx, current, maxWidth));
  return lines;
}

function truncateCanvasLine(ctx, line, maxWidth) {
  if (ctx.measureText(line).width <= maxWidth) {
    return line;
  }
  let trimmed = line;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}
