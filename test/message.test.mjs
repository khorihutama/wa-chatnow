import test from "node:test";
import assert from "node:assert/strict";
import {
  MESSAGE_TEMPLATES,
  getTemplateById,
  applyWaFormat,
  parseWaFormattedLine,
  parseWaFormattedLines,
} from "../src/lib/message.js";

test("provides all 5 UMKM Indonesian templates", () => {
  const ids = MESSAGE_TEMPLATES.map((t) => t.id);
  assert.deepEqual(ids, ["kosong", "order", "tanya", "booking", "komplain"]);
  assert.equal(getTemplateById("kosong").text, "");
  assert.match(getTemplateById("order").text, /Nama:/);
  assert.match(getTemplateById("order").text, /Pesanan:/);
  assert.match(getTemplateById("order").text, /Jumlah:/);
  assert.match(getTemplateById("order").text, /Kecamatan:/);
  assert.equal(getTemplateById("tidak-ada").id, "kosong");
});

test("applyWaFormat wraps selection, toggles unwrap, and inserts placeholder on empty selection", () => {
  // Wrap selection
  const b = applyWaFormat("Halo promo hari ini", 5, 10, "bold");
  assert.equal(b.text, "Halo *promo* hari ini");
  assert.equal(b.text.slice(b.selectionStart, b.selectionEnd), "promo");

  // Unwrap toggle when marker surrounds selection
  const unwrapped = applyWaFormat(b.text, b.selectionStart, b.selectionEnd, "bold");
  assert.equal(unwrapped.text, "Halo promo hari ini");

  // Trim outer spaces inside selection so WA renders properly
  const trimmed = applyWaFormat("Halo promo hari", 4, 11, "italic");
  assert.equal(trimmed.text, "Halo _promo_ hari");

  // Strike placeholder when no selection
  const emptySel = applyWaFormat("Harga: ", 7, 7, "strike");
  assert.equal(emptySel.text, "Harga: ~teks coret~");
  assert.equal(emptySel.text.slice(emptySel.selectionStart, emptySel.selectionEnd), "teks coret");
});

test("parseWaFormattedLines tokenizes bold, italic, strike, and newlines safely", () => {
  const segs = parseWaFormattedLine("Promo *diskon* _hari ini_ ~lama~ <script>x</script>");
  assert.deepEqual(segs, [
    { type: "text", value: "Promo " },
    { type: "bold", value: "diskon" },
    { type: "text", value: " " },
    { type: "italic", value: "hari ini" },
    { type: "text", value: " " },
    { type: "strike", value: "lama" },
    { type: "text", value: " <script>x</script>" },
  ]);

  const lines = parseWaFormattedLines("Baris 1\r\n*Baris 2*");
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[1], [{ type: "bold", value: "Baris 2" }]);
});
