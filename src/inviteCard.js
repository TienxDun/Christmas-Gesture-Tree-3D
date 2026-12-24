// DOM card builder for the invitation: one card, four independent visual styles.

import { invitationForDisplay, isInvitationStyle } from "./invitation.js?v=inv1";

const KICKERS = {
  velvet: "Thư mời Giáng Sinh",
  emerald: "Lễ Giáng Sinh",
  rose: "Thư mời",
  aurora: "Thư mời Giáng Sinh",
};

const EMBLEM_PINE = `<svg class="inv-emblem" viewBox="0 0 40 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M20 5 L12 17 H17 L10 28 H16 L8 40 H32 L24 28 H30 L23 17 H28 Z" />
  <path d="M20 40 V45" />
</svg>`;

const HOLLY = `<svg viewBox="0 0 40 26" fill="none" aria-hidden="true">
  <path d="M4 12 C9 3 17 3 21 10 C16 14 9 16 4 12 Z" fill="#2f6b3c" />
  <path d="M15 17 C22 9 31 10 35 19 C28 22 20 22 15 17 Z" fill="#3c7d48" />
  <circle cx="23" cy="14" r="3.2" fill="#c0392b" />
  <circle cx="28" cy="16" r="2.6" fill="#a93226" />
  <circle cx="26" cy="10.5" r="2.2" fill="#d64535" />
</svg>`;

const SNOWFLAKE = `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
  <path d="M20 4 V36 M7 12 L33 28 M33 12 L7 28" />
  <path d="M16.5 6.5 L20 10 L23.5 6.5 M16.5 33.5 L20 30 L23.5 33.5" />
  <path d="M9.5 15.5 L12.5 13.6 M30.5 24.5 L27.5 26.4 M30.5 15.5 L27.5 13.6 M9.5 24.5 L12.5 26.4" />
  <circle cx="20" cy="20" r="2.2" />
</svg>`;

function ornamentsFor(style) {
  if (style === "velvet") {
    return `
      <span class="orn orn-a" aria-hidden="true">${HOLLY}</span>
      <span class="orn orn-b" aria-hidden="true">${HOLLY}</span>`;
  }
  if (style === "rose") {
    return `
      <span class="orn orn-a" aria-hidden="true">${SNOWFLAKE}</span>
      <span class="orn orn-b" aria-hidden="true">${SNOWFLAKE}</span>`;
  }
  if (style === "aurora") {
    return `
      <span class="orn orn-a" aria-hidden="true">${SNOWFLAKE}</span>
      <span class="orn orn-b" aria-hidden="true">${SNOWFLAKE}</span>
      <span class="orn orn-c" aria-hidden="true">${SNOWFLAKE}</span>`;
  }
  return "";
}

export function applyInviteCard(card, invocation) {
  const inv = invitationForDisplay(invocation);
  const style = isInvitationStyle(inv.style) ? inv.style : "velvet";
  card.className = `inv-card s-${style}`;
  card.dataset.style = style;
  card.innerHTML = `
    <div class="inv-frame" aria-hidden="true"></div>
    <div class="inv-aurora" aria-hidden="true"></div>
    ${ornamentsFor(style)}
    <div class="inv-content">
      ${style === "emerald" ? EMBLEM_PINE : ""}
      <p class="inv-kicker"></p>
      <h2 class="inv-title"></h2>
      <div class="inv-rule" aria-hidden="true"><i></i></div>
      <p class="inv-to">Gửi <em></em></p>
      <p class="inv-msg"></p>
      <p class="inv-sign"><span class="inv-sign-lead">Thân mến,</span><span class="inv-sign-name"></span></p>
    </div>`;
  card.querySelector(".inv-kicker").textContent = KICKERS[style] || KICKERS.velvet;
  card.querySelector(".inv-title").textContent = inv.title;
  card.querySelector(".inv-to em").textContent = inv.to;
  card.querySelector(".inv-msg").textContent = inv.message;
  card.querySelector(".inv-sign-name").textContent = inv.from;
  return card;
}

export function createInviteCard(invitation) {
  const card = document.createElement("article");
  card.setAttribute("aria-label", "Thiệp mời Giáng Sinh");
  return applyInviteCard(card, invitation);
}

