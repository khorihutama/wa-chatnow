import { parseIndonesianPhone, buildWaLink } from "./lib/phone.js";
import {
  MESSAGE_TEMPLATES,
  getTemplateById,
  applyWaFormat,
  parseWaFormattedLines,
} from "./lib/message.js";
import {
  MAX_HISTORY_ITEMS,
  loadHistory,
  saveHistoryEntry,
  clearHistory,
  formatHistoryDate,
} from "./lib/history.js";
import { renderQrPoster } from "./lib/poster.js";

const els = {
  phoneInput: document.getElementById("phone-input"),
  pasteBtn: document.getElementById("paste-btn"),
  phoneStatus: document.getElementById("phone-status"),
  messageInput: document.getElementById("message-input"),
  templateButtons: Array.from(document.querySelectorAll("[data-template]")),
  formatButtons: Array.from(document.querySelectorAll("[data-format]")),
  previewRecipient: document.getElementById("preview-recipient"),
  previewBubble: document.getElementById("preview-bubble"),
  waLinkOutput: document.getElementById("wa-link-output"),
  copyLinkBtn: document.getElementById("copy-link-btn"),
  openWaBtn: document.getElementById("open-wa-btn"),
  openQrBtn: document.getElementById("open-qr-btn"),
  actionFeedback: document.getElementById("action-feedback"),
  historyCount: document.getElementById("history-count"),
  clearHistoryBtn: document.getElementById("clear-history-btn"),
  historyContainer: document.getElementById("history-container"),
  qrDialog: document.getElementById("qr-dialog"),
  qrPosterCanvas: document.getElementById("qr-poster-canvas"),
  qrError: document.getElementById("qr-error"),
  qrStoreInput: document.getElementById("qr-store-input"),
  qrCtaInput: document.getElementById("qr-cta-input"),
  qrShowPhone: document.getElementById("qr-show-phone"),
  downloadQrBtn: document.getElementById("download-qr-btn"),
  closeQrBtn: document.getElementById("close-qr-btn"),
  closeQrIconBtn: document.getElementById("close-qr-icon-btn"),
};

const state = {
  parsedPhone: parseIndonesianPhone(""),
  activeTemplateId: "kosong",
  currentUrl: "",
  copyResetTimer: null,
  history: [],
};

function safeStorage() {
  try {
    return window.localStorage;
  } catch (_) {
    return null;
  }
}

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      // Lanjut ke fallback textarea
    }
  }

  const helper = document.createElement("textarea");
  helper.value = text;
  helper.setAttribute("readonly", "");
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.appendChild(helper);
  helper.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (_) {
    ok = false;
  }
  document.body.removeChild(helper);
  return ok;
}

function renderPhoneStatus() {
  const res = state.parsedPhone;
  els.phoneStatus.textContent = res.message;
  els.phoneStatus.className = "phone-status";

  if (res.valid) {
    els.phoneStatus.classList.add("phone-status--valid");
  } else if (res.status === "empty") {
    els.phoneStatus.classList.add("phone-status--idle");
  } else {
    els.phoneStatus.classList.add("phone-status--warn");
  }
}

function renderBubblePreview() {
  const res = state.parsedPhone;
  els.previewRecipient.textContent = res.valid
    ? res.formatted
    : "Nomor tujuan belum diisi";

  const msg = els.messageInput.value;
  els.previewBubble.textContent = "";

  if (!msg.trim()) {
    els.previewBubble.className = "wa-bubble wa-bubble--empty";
    const p = document.createElement("p");
    p.className = "wa-bubble-placeholder";
    p.textContent = "Chat akan terbuka tanpa teks pembuka.";
    els.previewBubble.appendChild(p);
    return;
  }

  els.previewBubble.className = "wa-bubble";
  const lines = parseWaFormattedLines(msg);
  lines.forEach((segments, lineIdx) => {
    if (lineIdx > 0) {
      els.previewBubble.appendChild(document.createElement("br"));
    }
    segments.forEach((seg) => {
      if (seg.type === "bold") {
        const el = document.createElement("strong");
        el.textContent = seg.value;
        els.previewBubble.appendChild(el);
      } else if (seg.type === "italic") {
        const el = document.createElement("em");
        el.textContent = seg.value;
        els.previewBubble.appendChild(el);
      } else if (seg.type === "strike") {
        const el = document.createElement("s");
        el.textContent = seg.value;
        els.previewBubble.appendChild(el);
      } else {
        els.previewBubble.appendChild(document.createTextNode(seg.value));
      }
    });
  });
}

function renderLinkAndActions() {
  const res = state.parsedPhone;
  const url = res.valid ? buildWaLink(res.digits, els.messageInput.value) : "";
  state.currentUrl = url;

  if (url) {
    els.waLinkOutput.textContent = url;
    els.waLinkOutput.classList.remove("wa-link-output--empty");
    els.copyLinkBtn.disabled = false;
    els.openQrBtn.disabled = false;
    els.openWaBtn.setAttribute("href", url);
    els.openWaBtn.setAttribute("aria-disabled", "false");
    els.openWaBtn.removeAttribute("tabindex");
    els.openWaBtn.classList.remove("btn-disabled");
  } else {
    els.waLinkOutput.textContent =
      "Lengkapi nomor WA minimal 9 digit setelah +62 untuk membuat tautan otomatis.";
    els.waLinkOutput.classList.add("wa-link-output--empty");
    els.copyLinkBtn.disabled = true;
    els.openQrBtn.disabled = true;
    els.openWaBtn.removeAttribute("href");
    els.openWaBtn.setAttribute("aria-disabled", "true");
    els.openWaBtn.setAttribute("tabindex", "-1");
    els.openWaBtn.classList.add("btn-disabled");
  }
}

function syncTemplateSelection() {
  const currentText = els.messageInput.value;
  const matched = MESSAGE_TEMPLATES.find((tpl) => tpl.text === currentText);
  state.activeTemplateId = matched ? matched.id : "";

  els.templateButtons.forEach((btn) => {
    const isSelected = btn.dataset.template === state.activeTemplateId;
    btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
  });
}

function renderHistoryList() {
  const items = state.history;
  els.historyCount.textContent = `${items.length}/${MAX_HISTORY_ITEMS}`;
  els.clearHistoryBtn.hidden = items.length === 0;
  els.historyContainer.textContent = "";

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent =
      "Belum ada tautan tersimpan. Ketuk Salin Link untuk menyimpan hingga 5 tautan terakhir di perangkat ini.";
    els.historyContainer.appendChild(empty);
    return;
  }

  const list = document.createElement("ul");
  list.className = "history-list";

  items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "history-item";

    const meta = document.createElement("div");
    meta.className = "history-meta";

    const label = document.createElement("span");
    label.className = "history-label";
    label.textContent = item.label || item.phone;

    const sub = document.createElement("span");
    sub.className = "history-sub";
    const dateStr = formatHistoryDate(item.createdAt);
    sub.textContent = item.templateLabel ? `${item.templateLabel} · ${dateStr}` : dateStr;

    const urlEl = document.createElement("span");
    urlEl.className = "history-url";
    urlEl.textContent = item.url;

    meta.appendChild(label);
    meta.appendChild(sub);
    meta.appendChild(urlEl);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn-secondary btn-history-copy";
    copyBtn.textContent = "Salin";
    copyBtn.setAttribute("aria-label", `Salin ulang tautan ${item.label || item.phone}`);
    copyBtn.addEventListener("click", async () => {
      const ok = await copyText(item.url);
      if (ok) {
        copyBtn.textContent = "Tersalin ✓";
        window.setTimeout(() => {
          copyBtn.textContent = "Salin";
        }, 2000);
      }
    });

    li.appendChild(meta);
    li.appendChild(copyBtn);
    list.appendChild(li);
  });

  els.historyContainer.appendChild(list);
}

function updateAll() {
  state.parsedPhone = parseIndonesianPhone(els.phoneInput.value);
  renderPhoneStatus();
  renderBubblePreview();
  renderLinkAndActions();
}

function refreshQrPoster() {
  if (!state.currentUrl) {
    return;
  }
  try {
    renderQrPoster(els.qrPosterCanvas, {
      url: state.currentUrl,
      storeName: els.qrStoreInput.value,
      ctaTitle: els.qrCtaInput.value,
      phoneLabel: state.parsedPhone.formatted,
      showPhone: els.qrShowPhone.checked,
    });
    els.qrError.hidden = true;
    els.qrError.textContent = "";
    els.downloadQrBtn.disabled = false;
  } catch (err) {
    els.qrError.textContent =
      err instanceof Error ? err.message : "Gagal membuat gambar QR.";
    els.qrError.hidden = false;
    els.downloadQrBtn.disabled = true;
  }
}

function openQrPanel() {
  if (!state.currentUrl) {
    return;
  }
  refreshQrPoster();
  if (typeof els.qrDialog.showModal === "function") {
    els.qrDialog.showModal();
  } else {
    els.qrDialog.setAttribute("open", "");
  }
}

function closeQrPanel() {
  if (typeof els.qrDialog.close === "function" && els.qrDialog.open) {
    els.qrDialog.close();
  } else {
    els.qrDialog.removeAttribute("open");
  }
}

function downloadQrPng() {
  if (!state.currentUrl || els.downloadQrBtn.disabled) {
    return;
  }
  refreshQrPoster();
  const filename = `qr-wa-${state.parsedPhone.digits || "umkm"}.png`;
  const dataUrl = els.qrPosterCanvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// Event listeners
els.phoneInput.addEventListener("input", () => {
  updateAll();
});

els.pasteBtn.addEventListener("click", async () => {
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
    els.phoneInput.focus();
    els.actionFeedback.textContent =
      "Browser membatasi tempel otomatis. Tekan lama lalu pilih Tempel di kolom nomor.";
    return;
  }
  try {
    const clip = await navigator.clipboard.readText();
    if (!clip || !clip.trim()) {
      els.actionFeedback.textContent = "Clipboard kosong. Salin nomor terlebih dahulu.";
      return;
    }
    els.phoneInput.value = clip.trim();
    els.actionFeedback.textContent = "";
    updateAll();
    els.phoneInput.focus();
  } catch (_) {
    els.phoneInput.focus();
    els.actionFeedback.textContent =
      "Izin tempel ditolak browser. Tempel langsung di kolom nomor.";
  }
});

els.templateButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const tpl = getTemplateById(btn.dataset.template);
    els.messageInput.value = tpl.text;
    syncTemplateSelection();
    renderBubblePreview();
    renderLinkAndActions();
    if (tpl.text) {
      els.messageInput.focus();
    }
  });
});

els.formatButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const style = btn.dataset.format;
    const { selectionStart, selectionEnd, value } = els.messageInput;
    const formatted = applyWaFormat(value, selectionStart, selectionEnd, style);
    els.messageInput.value = formatted.text;
    els.messageInput.focus();
    els.messageInput.setSelectionRange(formatted.selectionStart, formatted.selectionEnd);
    syncTemplateSelection();
    renderBubblePreview();
    renderLinkAndActions();
  });
});

els.messageInput.addEventListener("input", () => {
  syncTemplateSelection();
  renderBubblePreview();
  renderLinkAndActions();
});

els.copyLinkBtn.addEventListener("click", async () => {
  if (!state.currentUrl) {
    return;
  }
  const ok = await copyText(state.currentUrl);
  if (!ok) {
    els.actionFeedback.textContent = "Gagal menyalin otomatis. Salin manual dari kotak tautan di atas.";
    return;
  }

  const tpl = MESSAGE_TEMPLATES.find((t) => t.id === state.activeTemplateId);
  const templateLabel =
    tpl && tpl.id !== "kosong"
      ? tpl.label
      : els.messageInput.value.trim()
        ? "Pesan khusus"
        : "Tanpa pesan";

  state.history = saveHistoryEntry(safeStorage(), {
    label: state.parsedPhone.formatted,
    phone: state.parsedPhone.digits,
    url: state.currentUrl,
    templateLabel,
  });
  renderHistoryList();

  els.copyLinkBtn.textContent = "Tersalin ✓";
  els.actionFeedback.textContent = "Tautan tersalin dan masuk ke Riwayat Terakhir.";
  if (state.copyResetTimer !== null) {
    window.clearTimeout(state.copyResetTimer);
  }
  state.copyResetTimer = window.setTimeout(() => {
    els.copyLinkBtn.textContent = "Salin Link";
    state.copyResetTimer = null;
  }, 2000);
});

els.openWaBtn.addEventListener("click", (event) => {
  if (!state.currentUrl) {
    event.preventDefault();
  }
});

els.openQrBtn.addEventListener("click", openQrPanel);
els.closeQrBtn.addEventListener("click", closeQrPanel);
els.closeQrIconBtn.addEventListener("click", closeQrPanel);
els.downloadQrBtn.addEventListener("click", downloadQrPng);

els.qrStoreInput.addEventListener("input", refreshQrPoster);
els.qrCtaInput.addEventListener("input", refreshQrPoster);
els.qrShowPhone.addEventListener("change", refreshQrPoster);

els.qrDialog.addEventListener("click", (event) => {
  if (event.target === els.qrDialog) {
    closeQrPanel();
  }
});

els.clearHistoryBtn.addEventListener("click", () => {
  state.history = clearHistory(safeStorage());
  renderHistoryList();
  els.actionFeedback.textContent = "Riwayat lokal telah dihapus.";
});

// Init
state.history = loadHistory(safeStorage());
renderHistoryList();
updateAll();
