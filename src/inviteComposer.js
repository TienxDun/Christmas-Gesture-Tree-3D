// Composer modal: sender writes the invitation, picks a style, then creates the share link.

import {
  INVITATION_STYLES,
  INVITATION_LIMITS,
  INVITATION_DEFAULTS,
  isInvitationStyle,
  normalizeInvitation,
} from "./invitation.js?v=inv1";
import { createInviteCard } from "./inviteCard.js?v=inv5";
import { refreshIcons } from "./icons.js?v=lucide1";

const STYLE_ORNAMENTS = {
  velvet:
    '<svg viewBox="0 0 40 26" fill="none" aria-hidden="true"><path d="M4 12 C9 3 17 3 21 10 C16 14 9 16 4 12 Z" fill="#2f6b3c"/><path d="M15 17 C22 9 31 10 35 19 C28 22 20 22 15 17 Z" fill="#3c7d48"/><circle cx="23" cy="14" r="3.2" fill="#c0392b"/><circle cx="28" cy="16" r="2.6" fill="#a93226"/><circle cx="26" cy="10.5" r="2.2" fill="#d64535"/></svg>',
  emerald:
    '<svg viewBox="0 0 40 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5 L12 17 H17 L10 28 H16 L8 40 H32 L24 28 H30 L23 17 H28 Z"/><path d="M20 40 V45"/></svg>',
  rose:
    '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M20 4 V36 M7 12 L33 28 M33 12 L7 28"/><path d="M16.5 6.5 L20 10 L23.5 6.5 M16.5 33.5 L20 30 L23.5 33.5"/><circle cx="20" cy="20" r="2.2"/></svg>',
  aurora:
    '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M20 4 V36 M7 12 L33 28 M33 12 L7 28"/><path d="M16.5 6.5 L20 10 L23.5 6.5 M16.5 33.5 L20 30 L23.5 33.5"/><circle cx="20" cy="20" r="2.2"/></svg>',
};

const STYLE_CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7.5"/></svg>';

const PREVIEW_W = 360;
const PREVIEW_H = 616;

export class InviteComposer {
  constructor({ modalEl, onSubmit, onNotify, onPreview }) {
    this.modalEl = modalEl;
    this.onSubmit = onSubmit;
    this.onNotify = onNotify || (() => {});
    this.onPreview = onPreview || (() => {});
    this.dialogEl = modalEl.querySelector(".inv-comp");
    this.bodyEl = modalEl.querySelector(".inv-comp-body");
    this.fitEl = modalEl.querySelector("#invite-preview-fit");
    this.sceneEl = modalEl.querySelector("#invite-preview");
    this.form = modalEl.querySelector("#invite-form");
    this.stylesEl = modalEl.querySelector("#invite-styles");
    this.previewSlot = modalEl.querySelector("#invite-preview-card");
    this.previewEnvelope = modalEl.querySelector("#invite-preview-envelope");
    this.inputTo = modalEl.querySelector("#invite-to");
    this.inputTitle = modalEl.querySelector("#invite-title");
    this.inputMessage = modalEl.querySelector("#invite-message");
    this.inputFrom = modalEl.querySelector("#invite-from");
    this.counterEl = modalEl.querySelector("#invite-msg-counter");
    this.statusEl = modalEl.querySelector("#invite-status");
    this.btnSubmit = modalEl.querySelector("#btn-invite-submit");
    this.btnSubmitLabel = modalEl.querySelector("#btn-invite-submit-label");
    this.btnPreview = modalEl.querySelector("#btn-invite-preview");
    this.btnClose = modalEl.querySelector("#btn-invite-close");
    this.btnCancel = modalEl.querySelector("#btn-invite-cancel");
    this.returnFocus = null;
    this.busy = false;
    this.style = INVITATION_DEFAULTS.style;
    this.styleButtons = [];

    this._buildStyleOptions();
    this._bind();
    this._syncPreview();
    this._onResize = () => this._layoutPreview();
    window.addEventListener("resize", this._onResize);
    window.addEventListener("orientationchange", this._onResize);
  }

  isOpen() {
    return !this.modalEl.hidden;
  }

  _layoutPreview() {
    const fit = this.fitEl;
    const scene = this.sceneEl;
    if (!fit || !scene) return;
    const compactLandscape = window.matchMedia("(orientation: landscape) and (max-height: 520px)").matches;
    const narrow = window.matchMedia("(max-width: 760px)").matches;
    let scale = 0;
    if (compactLandscape && this.isOpen() && this.dialogEl) {
      const cs = getComputedStyle(this.dialogEl);
      const availH = this.dialogEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (availH > 120) scale = Math.floor(availH) / PREVIEW_H;
    } else if (narrow && this.isOpen() && this.bodyEl) {
      const availW = this.bodyEl.clientWidth - 6;
      const availH = this.bodyEl.clientHeight - 104;
      if (availW > 80 && availH > 80) {
        scale = Math.min(availW / PREVIEW_W, availH / PREVIEW_H);
      }
    }
    if (scale > 0) {
      fit.style.width = `${Math.floor(PREVIEW_W * scale)}px`;
      fit.style.height = `${Math.floor(PREVIEW_H * scale)}px`;
      scene.style.transform = `scale(${scale})`;
    } else {
      fit.style.width = "";
      fit.style.height = "";
      scene.style.transform = "";
    }
  }

  open(initial = null) {
    const source = normalizeInvitation(initial) || { ...INVITATION_DEFAULTS };
    this.style = isInvitationStyle(source.style) ? source.style : INVITATION_DEFAULTS.style;
    this.inputTo.value = source.to || "";
    this.inputTitle.value = source.title || INVITATION_DEFAULTS.title;
    this.inputMessage.value = source.message || INVITATION_DEFAULTS.message;
    this.inputFrom.value = source.from || "";
    this.statusEl.textContent = "";
    this._setBusy(false);
    this._syncStyleButtons();
    this._syncPreview();
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.modalEl.hidden = false;
    refreshIcons();
    this._layoutPreview();
    this.inputTo.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      this._layoutPreview();
      if (this.isOpen() && !this.modalEl.contains(document.activeElement)) {
        this.inputTo.focus({ preventScroll: true });
      }
    });
  }

  close() {
    if (this.busy) return;
    this.modalEl.hidden = true;
    if (this.returnFocus && document.contains(this.returnFocus)) {
      this.returnFocus.focus({ preventScroll: true });
    }
    this.returnFocus = null;
  }

  _buildStyleOptions() {
    const options = INVITATION_STYLES.map((style) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inv-style-chip";
      btn.setAttribute("role", "radio");
      btn.dataset.style = style.id;
      btn.title = style.name;
      btn.setAttribute("aria-label", `Kiểu thiệp ${style.name}`);

      const art = document.createElement("span");
      art.className = `inv-style-art s-${style.id}`;
      art.setAttribute("aria-hidden", "true");

      const orn = document.createElement("span");
      orn.className = "inv-style-orn";
      orn.innerHTML = STYLE_ORNAMENTS[style.id] || "";

      const title = document.createElement("span");
      title.className = "inv-style-title";
      title.textContent = "Giáng Sinh";

      const seal = document.createElement("span");
      seal.className = "inv-style-seal";

      art.append(orn, title, seal);

      const check = document.createElement("span");
      check.className = "inv-style-check";
      check.setAttribute("aria-hidden", "true");
      check.innerHTML = STYLE_CHECK;

      btn.append(art, check);
      btn.addEventListener("click", () => {
        this.style = style.id;
        this._syncStyleButtons();
        this._syncPreview();
      });
      return btn;
    });
    this.styleButtons = options;
    this.stylesEl.replaceChildren(...options);
  }

  focusPreview() {
    if (this.btnPreview && this.isOpen()) {
      this.btnPreview.focus({ preventScroll: true });
    }
  }

  _syncStyleButtons() {
    for (const btn of this.styleButtons) {
      const active = btn.dataset.style === this.style;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", String(active));
      btn.tabIndex = active ? 0 : -1;
    }
  }

  _currentInvitation() {
    return {
      style: this.style,
      to: this.inputTo.value,
      title: this.inputTitle.value,
      message: this.inputMessage.value,
      from: this.inputFrom.value,
    };
  }

  _syncPreview() {
    const invitation = this._currentInvitation();
    this.previewSlot.replaceChildren(createInviteCard(invitation));
    if (this.previewEnvelope) {
      this.previewEnvelope.className = `inv-envelope s-${this.style}`;
    }
    const msgLen = this.inputMessage.value.trim().length;
    this.counterEl.textContent = `${msgLen}/${INVITATION_LIMITS.message}`;
  }

  _bind() {
    this.modalEl.addEventListener("click", (e) => {
      if (e.target === this.modalEl) this.close();
    });
    this.btnClose.addEventListener("click", () => this.close());
    this.btnCancel.addEventListener("click", () => this.close());
    if (this.btnPreview) {
      this.btnPreview.addEventListener("click", () => {
        if (this.busy) return;
        this.onPreview(this._currentInvitation());
      });
    }
    for (const input of [this.inputTo, this.inputTitle, this.inputMessage, this.inputFrom]) {
      input.addEventListener("input", () => {
        this.statusEl.textContent = "";
        this._syncPreview();
      });
    }
    this.stylesEl.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const dir = e.key === "ArrowRight" ? 1 : -1;
      const idx = INVITATION_STYLES.findIndex((style) => style.id === this.style);
      const next = INVITATION_STYLES[(idx + dir + INVITATION_STYLES.length) % INVITATION_STYLES.length];
      this.style = next.id;
      this._syncStyleButtons();
      this._syncPreview();
      const activeBtn = this.styleButtons.find((btn) => btn.dataset.style === next.id);
      if (activeBtn) activeBtn.focus();
      e.preventDefault();
    });
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this._handleSubmit();
    });
  }

  _setBusy(busy, done = 0, total = 0) {
    this.busy = busy;
    this.btnSubmit.disabled = busy;
    this.btnCancel.disabled = busy;
    this.btnClose.disabled = busy;
    if (this.btnPreview) this.btnPreview.disabled = busy;
    this.btnSubmit.classList.toggle("is-busy", busy);
    this.btnSubmit.setAttribute("aria-busy", String(busy));
    if (this.btnSubmitLabel) {
      if (busy) {
        this.btnSubmitLabel.textContent =
          total > 1 && done > 0 ? `Đang tạo link… ${Math.min(done, total)}/${total}` : "Đang tạo link…";
      } else {
        this.btnSubmitLabel.textContent = "Tạo link & gửi thiệp";
      }
    }
  }

  async _handleSubmit() {
    if (this.busy) return;
    const invitation = normalizeInvitation(this._currentInvitation());
    if (!invitation || !invitation.to) {
      this.statusEl.textContent = "Nhập tên người nhận để đặt lên thiệp nhé.";
      this.inputTo.focus();
      return;
    }
    if (!invitation.from) {
      this.statusEl.textContent = "Nhập tên của bạn để ký tên nhé.";
      this.inputFrom.focus();
      return;
    }
    this.statusEl.textContent = "";
    this._setBusy(true);
    try {
      await this.onSubmit(invitation, {
        onProgress: (done, total) => this._setBusy(true, done, total),
      });
      this._setBusy(false);
      this.modalEl.hidden = true;
      this.returnFocus = null;
    } catch (err) {
      this._setBusy(false);
      this.statusEl.textContent = err?.message || "Chưa tạo được link chia sẻ, bạn thử lại nhé.";
    }
  }
}
