// Small dialog that presents a share link with copy / native share actions.

import { refreshIcons, setIcon } from "./icons.js?v=lucide1";
import qrcode from "./vendor/qrcode-generator.js?v=qr1";

const QR_CANVAS_SIZE = 512;
const QR_QUIET_ZONE = 4;

export class ShareDialog {
  constructor({ modalEl, onNotify }) {
    this.modalEl = modalEl;
    this.onNotify = onNotify || (() => {});
    this.linkInput = modalEl.querySelector("#share-link-input");
    this.copyStrip = modalEl.querySelector("#share-link-copy");
    this.iconEl = modalEl.querySelector("#share-link-icon");
    this.btnNative = modalEl.querySelector("#btn-share-native");
    this.statusEl = modalEl.querySelector("#share-status");
    this.btnClose = modalEl.querySelector("#btn-share-close");
    this.qrBlock = modalEl.querySelector("#share-qr");
    this.qrCanvas = modalEl.querySelector("#share-qr-canvas");
    this.btnQrDownload = modalEl.querySelector("#btn-share-qr-download");
    this.link = "";
    this.returnFocus = null;
    this.copiedTimer = null;

    this.btnClose.addEventListener("click", () => this.close());
    this.modalEl.addEventListener("click", (e) => {
      if (e.target === this.modalEl) this.close();
    });
    this.copyStrip.addEventListener("click", () => this._copy());
    this.copyStrip.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this._copy();
      }
    });
    if (this.btnNative && typeof navigator.share === "function") {
      this.btnNative.hidden = false;
      this.btnNative.addEventListener("click", () => this._nativeShare());
    }
    if (this.btnQrDownload) {
      this.btnQrDownload.addEventListener("click", () => this._downloadQr());
    }
  }

  isOpen() {
    return !this.modalEl.hidden;
  }

  open(link) {
    this.link = link;
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.linkInput.value = link;
    this.statusEl.textContent = "";
    this._resetCopied();
    this._renderQr(link);
    this.modalEl.hidden = false;
    refreshIcons();
    this.copyStrip.focus({ preventScroll: true });
  }

  close() {
    this._resetCopied();
    this.modalEl.hidden = true;
    if (this.returnFocus && document.contains(this.returnFocus)) {
      this.returnFocus.focus({ preventScroll: true });
    }
    this.returnFocus = null;
  }

  _resetCopied() {
    if (this.copiedTimer !== null) {
      clearTimeout(this.copiedTimer);
      this.copiedTimer = null;
    }
    if (!this.copyStrip.classList.contains("is-copied")) return;
    this.copyStrip.classList.remove("is-copied");
    if (this.iconEl) setIcon(this.iconEl, "copy", "ui-icon");
  }

  _renderQr(link) {
    if (!this.qrBlock || !this.qrCanvas) return;
    let qr;
    try {
      qr = qrcode(0, "M");
      qr.addData(link);
      qr.make();
    } catch {
      this.qrBlock.hidden = true;
      return;
    }
    const count = qr.getModuleCount();
    const total = count + QR_QUIET_ZONE * 2;
    const cell = Math.max(1, Math.floor(QR_CANVAS_SIZE / total));
    const px = cell * total;
    this.qrCanvas.width = px;
    this.qrCanvas.height = px;
    const ctx = this.qrCanvas.getContext("2d");
    if (!ctx) {
      this.qrBlock.hidden = true;
      return;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = "#0a1524";
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (!qr.isDark(row, col)) continue;
        ctx.fillRect(
          (col + QR_QUIET_ZONE) * cell,
          (row + QR_QUIET_ZONE) * cell,
          cell,
          cell
        );
      }
    }
    this.qrBlock.hidden = false;
  }

  _downloadQr() {
    if (!this.link || !this.qrCanvas || !this.qrCanvas.width) return;
    try {
      const dataUrl = this.qrCanvas.toDataURL("image/png");
      const anchor = document.createElement("a");
      anchor.href = dataUrl;
      anchor.download = "ma-qr-cay-thong.png";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      this.onNotify("Đã tải mã QR về máy");
    } catch {
      this.onNotify("Chưa tải được mã QR — bạn chụp màn hình mã nhé.");
    }
  }

  _showCopied(copied) {
    if (!copied) {
      this.statusEl.textContent = "Chưa sao chép được — bạn chọn link trên rồi copy thủ công nhé.";
      return;
    }
    this.statusEl.textContent = "";
    this.copyStrip.classList.add("is-copied");
    if (this.iconEl) setIcon(this.iconEl, "check", "ui-icon");
    if (this.copiedTimer !== null) clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this._resetCopied(), 2200);
  }

  async _copy() {
    let copied = false;
    try {
      await navigator.clipboard.writeText(this.link);
      copied = true;
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        this.linkInput.focus();
        this.linkInput.select();
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
    }
    this._showCopied(copied);
  }

  async _nativeShare() {
    try {
      await navigator.share({
        title: "Cây Thông Ký Ức",
        text: "Một cây thông Giáng sinh kèm ảnh và lời chúc gửi tặng bạn.",
        url: this.link,
      });
    } catch (err) {
      if (err && err.name === "AbortError") return;
      this.onNotify("Chưa mở được bảng chia sẻ — bạn sao chép link nhé.");
    }
  }
}
