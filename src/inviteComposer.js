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

export class InviteComposer {
  constructor({ modalEl, onSubmit, onNotify, onPreview }) {
    this.modalEl = modalEl;
    this.onSubmit = onSubmit;
    this.onNotify = onNotify || (() => {});
    this.onPreview = onPreview || (() => {});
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
  }

  isOpen() {
    return !this.modalEl.hidden;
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
    this.inputTo.focus({ preventScroll: true });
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

      const thumb = document.createElement("span");
      thumb.className = `inv-style-thumb s-${style.id}`;
      thumb.setAttribute("aria-hidden", "true");

      const copy = document.createElement("span");
      copy.className = "inv-style-copy";
      const name = document.createElement("span");
      name.className = "inv-style-name";
      name.textContent = style.name;
      copy.append(name);

      btn.append(thumb, copy);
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
