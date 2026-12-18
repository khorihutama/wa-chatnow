import test from "node:test";
import assert from "node:assert/strict";
import { encodeQR } from "../src/lib/qrcode.js";

function assertFinderPattern(modules, ox, oy) {
  for (let dy = 0; dy < 7; dy++) {
    for (let dx = 0; dx < 7; dx++) {
      const dist = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      const expected = dist !== 2 ? 1 : 0;
      assert.equal(
        modules[oy + dy][ox + dx],
        expected,
        `finder mismatch at (${ox + dx}, ${oy + dy})`
      );
    }
  }
}

test("encodes short wa.me URL with valid QR geometry, finder, timing, and dark module", () => {
  const qr = encodeQR("https://wa.me/6281234567890");
  assert.equal(qr.level, "M");
  assert.equal(qr.size, qr.version * 4 + 17);
  assert.equal(qr.modules.length, qr.size);

  assertFinderPattern(qr.modules, 0, 0);
  assertFinderPattern(qr.modules, qr.size - 7, 0);
  assertFinderPattern(qr.modules, 0, qr.size - 7);

  // Dark module at (8, size - 8)
  assert.equal(qr.modules[qr.size - 8][8], 1);

  // Timing pattern at row 6 and col 6 between finders
  for (let i = 8; i < qr.size - 8; i++) {
    assert.equal(qr.modules[6][i], i % 2 === 0 ? 1 : 0);
    assert.equal(qr.modules[i][6], i % 2 === 0 ? 1 : 0);
  }
});

test("encodes long UTF-8 wa.me URL with Indonesian message and scales version cleanly", () => {
  const longUrl =
    "https://wa.me/6281234567890?text=" +
    encodeURIComponent(
      "Halo Kak, saya mau *order*:\nNama: Sari\nPesanan: Kopi Susu Gula Aren 3 botol\nKecamatan: Coblong, Bandung"
    );
  const qr = encodeQR(longUrl);
  assert.ok(qr.version >= 4 && qr.version <= 20);
  assert.equal(qr.size, qr.version * 4 + 17);
  assertFinderPattern(qr.modules, 0, 0);
  assertFinderPattern(qr.modules, qr.size - 7, 0);
  assertFinderPattern(qr.modules, 0, qr.size - 7);
});

test("throws clear errors on empty or oversized input", () => {
  assert.throws(() => encodeQR(""), /kosong/);
  assert.throws(() => encodeQR("a".repeat(2000)), /terlalu panjang/);
});
