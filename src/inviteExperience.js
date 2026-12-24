// Receiver experience: sealed envelope → tap → wax breaks, flap opens, card slides out, music plays.

import { createInviteCard } from "./inviteCard.js?v=inv1";
import { createMusicBox } from "./musicBox.js?v=mb1";
import { refreshIcons, setIcon } from "./icons.js?v=lucide1";

const OPEN_DURATION_MS = 1500;

export class InviteExperience {
  constructor({ stageEl, onEnterTree }) {
    this.stageEl = stageEl;
    this.onEnterTree = onEnterTree || (() => {});
    this.sceneEl = stageEl.querySelector("#invite-scene");
    this.cardSlot = stageEl.querySelector("#invite-card-slot");
    this.envelopeBtn = stageEl.querySelector("#invite-envelope");
    this.afterEl = stageEl.querySelector("#invite-after");
    this.openTreeBtn = stageEl.querySelector("#btn-invite-open-tree");
    this.muteBtn = stageEl.querySelector("#invite-mute");
    this.music = createMusicBox();
    this.phase = "idle";
    this.openTimer = null;
    this.invitation = null;

    this.envelopeBtn.addEventListener("click", () => this._beginOpen());
    this.muteBtn.addEventListener("click", () => this._toggleMute());
    this.openTreeBtn.addEventListener("click", () => this.dismiss());
  }

  isOpen() {
    return !this.stageEl.hidden;
  }

  open(invitation) {
    this.invitation = invitation;
    const style = invitation.style || "velvet";
    this.cardSlot.replaceChildren(createInviteCard(invitation));
    this.sceneEl.dataset.style = style;
    this.stageEl.dataset.style = style;
    this.envelopeBtn.className = `inv-envelope s-${style}`;
    this._clearTimer();
    this.phase = "sealed";
    this.sceneEl.dataset.phase = "sealed";
    this.afterEl.hidden = true;
    this.afterEl.classList.remove("is-visible");
    this._syncMuteButton();
    this.stageEl.hidden = false;
    this.stageEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-invitation-mode");
    refreshIcons();
    this.envelopeBtn.focus({ preventScroll: true });
  }

  _beginOpen() {
    if (this.phase !== "sealed") return;
    this.phase = "opening";
    this.sceneEl.dataset.phase = "opening";
    this.music.play();
    this._syncMuteButton();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    this.openTimer = setTimeout(() => {
      this.openTimer = null;
      if (this.phase !== "opening") return;
      this.phase = "open";
      this.sceneEl.dataset.phase = "open";
      this.afterEl.hidden = false;
      this.afterEl.classList.add("is-visible");
      refreshIcons();
      this.openTreeBtn.focus({ preventScroll: true });
    }, reduced ? 450 : OPEN_DURATION_MS);
  }

  dismiss() {
    if (!this.isOpen()) return;
    this._clearTimer();
    this.phase = "idle";
    this.music.stop();
    this.stageEl.hidden = true;
    this.stageEl.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-invitation-mode");
    this.onEnterTree();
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
