// Receiver experience: sealed envelope → tap → wax breaks, flap opens, card slides out, music plays.

import { createInviteCard } from "./inviteCard.js?v=inv5";
import { createMusicBox } from "./musicBox.js?v=mb4";
import { createIconEl, refreshIcons, setIcon } from "./icons.js?v=lucide1";
import { fadeThrough } from "./pageTransition.js?v=pt3";

const OPEN_DURATION_MS = 1500;
const SNOWFLAKE_COUNT = 44;

export class InviteExperience {
  constructor({ stageEl, onEnterTree, onPreviewClose }) {
    this.stageEl = stageEl;
    this.onEnterTree = onEnterTree || (() => {});
    this.onPreviewClose = onPreviewClose || (() => {});
    this.sceneEl = stageEl.querySelector("#invite-scene");
    this.cardSlot = stageEl.querySelector("#invite-card-slot");
    this.envelopeBtn = stageEl.querySelector("#invite-envelope");
    this.afterEl = stageEl.querySelector("#invite-after");
    this.previewBackBtn = stageEl.querySelector("#btn-invite-preview-back");
    this.openTreeBtn = null;
    this.openTreeLabel = null;
    this.snowEl = stageEl.querySelector("#invite-snow");
    this.tapHintEl = stageEl.querySelector("#invite-tap-hint");
    this.muteBtn = stageEl.querySelector("#invite-mute");
    this.music = createMusicBox();
    this.phase = "idle";
    this.openTimer = null;
    this.invitation = null;
    this.preview = false;
    this.closing = false;
    this.openToken = 0;
    this.pendingPreview = false;

    this._buildSnow();
    this.envelopeBtn.addEventListener("click", () => this._beginOpen());
    this.muteBtn.addEventListener("click", () => this._toggleMute());
    this.previewBackBtn.addEventListener("click", () => this.dismiss());
    window.addEventListener("resize", () => this._updateSceneScale());
  }

  _updateSceneScale() {
    if (!this.isOpen()) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cap = this.preview ? 1.45 : 1.1;
    const padX = this.preview ? 24 : 20;
    const shortSide = this.preview ? h <= 563 : h <= 520;
    const fitW = (w - padX) / 360;
    const fitH = shortSide ? (h - 16) / 490 : (h - 36) / 596;
    const scale = Math.max(0.5, Math.min(cap, fitW, fitH));
    this.sceneEl.style.setProperty("--inv-s", scale.toFixed(4));
  }

  _buildSnow() {
    if (!this.snowEl) return;
    const flakes = [];
    for (let i = 0; i < SNOWFLAKE_COUNT; i += 1) {
      const flake = document.createElement("span");
      const near = Math.random() > 0.72;
      const size = near ? 4 + Math.random() * 2.4 : 2 + Math.random() * 2.2;
      flake.style.setProperty("--x", `${(Math.random() * 100).toFixed(2)}%`);
      flake.style.setProperty("--size", `${size.toFixed(2)}px`);
      flake.style.setProperty("--dur", `${(near ? 8 : 11) + Math.random() * 8}s`);
      flake.style.setProperty("--delay", `${(-Math.random() * 18).toFixed(2)}s`);
      flake.style.setProperty("--drift", `${(Math.random() * 70 - 35).toFixed(1)}px`);
      flake.style.setProperty("--op", `${(near ? 0.75 : 0.4) + Math.random() * 0.2}`);
      flake.style.setProperty("--blur", near ? "0px" : `${(Math.random() * 0.8).toFixed(2)}px`);
      flakes.push(flake);
    }
    this.snowEl.replaceChildren(...flakes);
  }

  isOpen() {
    return !this.stageEl.hidden;
  }

  isPreview() {
    return this.isOpen() && this.preview;
  }

  isPendingPreview() {
    return !this.isOpen() && this.pendingPreview;
  }

  cancelPendingPreview() {
    if (!this.pendingPreview) return;
    this.openToken += 1;
    this.pendingPreview = false;
  }

  open(invitation, options = {}) {
    this.closing = false;
    this.openToken += 1;
    const token = this.openToken;
    if (options.fade) {
      this.pendingPreview = Boolean(options.preview) && !this.isOpen();
      fadeThrough(() => {
        if (token !== this.openToken) return;
        this.pendingPreview = false;
        this._openNow(invitation, options);
      }, { holdMs: 40 });
    } else {
      this.pendingPreview = false;
      this._openNow(invitation, options);
    }
  }

  _openNow(invitation, options = {}) {
    this.closing = false;
    this.invitation = invitation;
    this.preview = Boolean(options.preview);
    const style = invitation.style || "velvet";
    this.cardSlot.replaceChildren(createInviteCard(invitation, { cta: true }));
    this.openTreeBtn = this.cardSlot.querySelector("[data-invite-cta]");
    this.openTreeLabel = this.openTreeBtn.querySelector(".inv-cta-label");
    this.openTreeBtn.addEventListener("click", () => this.dismiss());
    this.openTreeBtn.classList.toggle("is-back", this.preview);
    this.openTreeLabel.textContent = this.preview ? "Quay lại chỉnh thiệp" : "Mở cây thông ký ức";
    this._setOpenTreeIcon(this.preview ? "arrow-left" : "arrow-right");
    this.sceneEl.dataset.style = style;
    this.stageEl.dataset.style = style;
    this.envelopeBtn.className = `inv-envelope s-${style}`;
    this._clearTimer();
    this.phase = "sealed";
    this.sceneEl.dataset.phase = "sealed";
    this._showPreviewBack(this.preview);
    this.stageEl.classList.toggle("is-preview", this.preview);
    this.tapHintEl.textContent = this.preview
      ? "Chạm vào phong bì để xem trước thiệp"
      : "Chạm vào phong bì để mở thiệp";
    this._syncMuteButton();
    this.music.prepare();
    this.stageEl.hidden = false;
    this.stageEl.setAttribute("aria-hidden", "false");
    this._updateSceneScale();
    document.body.classList.add("is-invitation-mode");
    refreshIcons();
    this.envelopeBtn.focus({ preventScroll: true });
  }

  _showPreviewBack(visible) {
    this.afterEl.hidden = !visible;
    this.afterEl.classList.toggle("is-visible", visible);
  }

  _setOpenTreeIcon(name) {
    const current = this.openTreeBtn.querySelector(".ui-icon");
    if (!current) return;
    current.replaceWith(createIconEl(name, "ui-icon"));
    refreshIcons();
  }

  _beginOpen() {
    if (this.phase !== "sealed") return;
    this.phase = "opening";
    this.sceneEl.dataset.phase = "opening";
    this.music.playOpen(() => {
      if (this.closing || !this.isOpen()) return;
      this.music.play();
    });
    this._syncMuteButton();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    this.openTimer = setTimeout(() => {
      this.openTimer = null;
      if (this.phase !== "opening") return;
      this.phase = "open";
      this.sceneEl.dataset.phase = "open";
      this._showPreviewBack(false);
      refreshIcons();
      this.openTreeBtn.focus({ preventScroll: true });
    }, reduced ? 450 : OPEN_DURATION_MS);
  }

  dismiss() {
    if (!this.isOpen() || this.closing) return;
    this.closing = true;
    const wasPreview = this.preview;
    this.music.stop();
    fadeThrough(() => {
      this.preview = false;
      this._clearTimer();
      this.phase = "idle";
      this.stageEl.hidden = true;
      this.stageEl.setAttribute("aria-hidden", "true");
      this.stageEl.classList.remove("is-preview");
      this._showPreviewBack(false);
      document.body.classList.remove("is-invitation-mode");
      this.closing = false;
      if (wasPreview) {
        this.onPreviewClose();
      } else {
        this.onEnterTree();
      }
    }, { holdMs: 60 });
  }

  _toggleMute() {
    this.music.setMuted(!this.music.isMuted());
    this._syncMuteButton();
  }

  _syncMuteButton() {
    const muted = this.music.isMuted();
    this.muteBtn.setAttribute("aria-pressed", String(muted));
    this.muteBtn.setAttribute("aria-label", muted ? "Bật nhạc hộp" : "Tắt nhạc hộp");
    this.muteBtn.title = muted ? "Bật nhạc hộp" : "Tắt nhạc hộp";
    this.muteBtn.classList.toggle("is-muted", muted);
    setIcon(this.muteBtn, muted ? "volume-x" : "volume-2");
  }

  _clearTimer() {
    if (this.openTimer !== null) {
      clearTimeout(this.openTimer);
      this.openTimer = null;
    }
  }
}
