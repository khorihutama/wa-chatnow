import test from "node:test";
import assert from "node:assert/strict";
import {
  parseIndonesianPhone,
  formatIndonesianPhone,
  buildWaLink,
} from "../src/lib/phone.js";

test("normalizes standard Indonesian formats to 62...", () => {
  const cases = [
    ["0812-3456-7890", "6281234567890", "+62 812-3456-7890"],
    ["+62 812 3456 7890", "6281234567890", "+62 812-3456-7890"],
    ["6281234567890", "6281234567890", "+62 812-3456-7890"],
    ["81234567890", "6281234567890", "+62 812-3456-7890"],
    ["0062 812.3456.7890", "6281234567890", "+62 812-3456-7890"],
    ["+62 0812-3456-7890", "6281234567890", "+62 812-3456-7890"],
    ["0812345678", "62812345678", "+62 812-345-678"],
  ];

  for (const [input, wantDigits, wantFormatted] of cases) {
    const res = parseIndonesianPhone(input);
    assert.equal(res.valid, true, `expected valid for ${input}`);
    assert.equal(res.status, "valid");
    assert.equal(res.digits, wantDigits);
    assert.equal(res.formatted, wantFormatted);
    assert.equal(res.message, `Terbaca: ${wantFormatted}`);
  }
});

test("extracts Indonesian phone from messy copied chat text", () => {
  const r1 = parseIndonesianPhone("Hubungi Bu Sari 0812.3456.7890 WA");
  assert.equal(r1.valid, true);
  assert.equal(r1.digits, "6281234567890");
  assert.equal(r1.formatted, "+62 812-3456-7890");

  const r2 = parseIndonesianPhone("Order 2 pcs hubungi admin +62 813-9988-7766 sebelum jam 17");
  assert.equal(r2.valid, true);
  assert.equal(r2.digits, "6281399887766");
  assert.equal(r2.formatted, "+62 813-9988-7766");
});

test("rejects empty, invalid, too short (<9 digits after 62), and too long numbers", () => {
  const empty = parseIndonesianPhone("   ");
  assert.equal(empty.valid, false);
  assert.equal(empty.status, "empty");

  const noDigits = parseIndonesianPhone("Halo kak mau tanya");
  assert.equal(noDigits.valid, false);
  assert.equal(noDigits.status, "invalid");

  const tooShort = parseIndonesianPhone("0812-3456"); // 7 local digits
  assert.equal(tooShort.valid, false);
  assert.equal(tooShort.status, "too_short");

  const exactly8 = parseIndonesianPhone("081234567"); // 8 local digits -> still <9
  assert.equal(exactly8.valid, false);
  assert.equal(exactly8.status, "too_short");

  const tooLong = parseIndonesianPhone("0812345678901234"); // 15 local digits > 13
  assert.equal(tooLong.valid, false);
  assert.equal(tooLong.status, "too_long");
});

test("prevents URL parameter injection from phone input and message", () => {
  const injected = parseIndonesianPhone("+6281234567890&text=pesan-palsu#frag");
  assert.equal(injected.valid, true);
  assert.equal(injected.digits, "6281234567890");

  const linkNoMsg = buildWaLink(injected.digits, "");
  assert.equal(linkNoMsg, "https://wa.me/6281234567890");

  // Direct buildWaLink rejects non-digit injection attempts
  assert.equal(buildWaLink("6281234567890&text=evil", "halo"), "");
  assert.equal(buildWaLink("62812345", "halo"), "");

  // Message containing &, ?, =, #, newlines, and Unicode is safely encoded
  const msg = "Halo & tanya? harga=50%\n*Order* #12";
  const linkWithMsg = buildWaLink("6281234567890", msg);
  assert.equal(
    linkWithMsg,
    "https://wa.me/6281234567890?text=Halo%20%26%20tanya%3F%20harga%3D50%25%0A*Order*%20%2312"
  );
  const parsed = new URL(linkWithMsg);
  assert.equal(parsed.origin, "https://wa.me");
  assert.equal(parsed.pathname, "/6281234567890");
  assert.equal(parsed.searchParams.get("text"), msg);
  assert.equal(Array.from(parsed.searchParams.keys()).length, 1);
});

test("omits ?text query when message is whitespace-only", () => {
  assert.equal(buildWaLink("6281234567890", "   \n\t  "), "https://wa.me/6281234567890");
  assert.equal(formatIndonesianPhone("6281234567890"), "+62 812-3456-7890");
});
