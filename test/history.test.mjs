import test from "node:test";
import assert from "node:assert/strict";
import {
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ITEMS,
  loadHistory,
  saveHistoryEntry,
  clearHistory,
  formatHistoryDate,
} from "../src/lib/history.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test("saves up to 5 recent links, deduplicates by URL, and clears cleanly", () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadHistory(storage), []);

  for (let i = 1; i <= 7; i++) {
    saveHistoryEntry(storage, {
      label: `+62 812-0000-000${i}`,
      phone: `628120000000${i}`,
      url: `https://wa.me/628120000000${i}`,
      templateLabel: "Order Barang",
      createdAt: `2026-12-18T01:0${i}:00.000Z`,
    });
  }

  const list = loadHistory(storage);
  assert.equal(list.length, MAX_HISTORY_ITEMS);
  assert.equal(list[0].url, "https://wa.me/6281200000007");
  assert.equal(list[4].url, "https://wa.me/6281200000003");

  // Re-saving an existing URL moves it to the top without duplicating
  saveHistoryEntry(storage, {
    label: "+62 812-0000-0004",
    phone: "6281200000004",
    url: "https://wa.me/6281200000004",
    templateLabel: "Tanya Harga",
  });
  const deduped = loadHistory(storage);
  assert.equal(deduped.length, 5);
  assert.equal(deduped[0].url, "https://wa.me/6281200000004");
  assert.equal(deduped.filter((x) => x.url === "https://wa.me/6281200000004").length, 1);

  clearHistory(storage);
  assert.deepEqual(loadHistory(storage), []);
});

test("ignores malformed JSON and non-wa.me URLs in storage", () => {
  const storage = createMemoryStorage();
  storage.setItem(HISTORY_STORAGE_KEY, "{broken json");
  assert.deepEqual(loadHistory(storage), []);

  storage.setItem(
    HISTORY_STORAGE_KEY,
    JSON.stringify([
      { label: "evil", url: "javascript:alert(1)" },
      { label: "+62 812-3456-7890", url: "https://wa.me/6281234567890" },
    ])
  );
  const loaded = loadHistory(storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].url, "https://wa.me/6281234567890");

  // Rejects saving non-wa.me URL
  const afterReject = saveHistoryEntry(storage, { label: "x", phone: "1", url: "https://evil.example" });
  assert.equal(afterReject.length, 1);

  assert.equal(formatHistoryDate("invalid-date"), "-");
  assert.notEqual(formatHistoryDate("2026-12-18T02:00:00.000Z"), "-");
});
