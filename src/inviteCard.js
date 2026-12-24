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

const TITLE_FONTS = {
  velvet: 'normal 700 36px "Cormorant Garamond", Georgia, serif',
  emerald: 'normal 600 36px "Cormorant Garamond", Georgia, serif',
  rose: 'italic 600 36px "Cormorant Garamond", Georgia, serif',
  aurora: 'italic 600 36px "Cormorant Garamond", Georgia, serif',
};
const MESSAGE_FONT = 'normal 400 15.5px "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, sans-serif';
const TO_FONT = 'italic 600 21px "Cormorant Garamond", Georgia, serif';
const SIGN_LEAD_FONT = 'italic 400 16px "Cormorant Garamond", Georgia, serif';
const SIGN_NAME_FONT = 'italic 700 27px "Cormorant Garamond", Georgia, serif';
const TITLE_AVAILABLE = 298;
const TITLE_MIN_ONELINE = 27;
const MESSAGE_AVAILABLE = 298;

let measureEl = null;
let wrapEl = null;

function measureTextWidth(text, font) {
  if (!document.body) return 0;
  if (!measureEl) {
    measureEl = document.createElement("span");
    measureEl.setAttribute("aria-hidden", "true");
    measureEl.style.cssText =
      "position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap;pointer-events:none;";
    document.body.appendChild(measureEl);
  }
  measureEl.style.font = font;
  measureEl.textContent = text;
  return measureEl.getBoundingClientRect().width || measureEl.offsetWidth || 0;
}

function fitWrappedTitle(text, font) {
  if (!document.body) return 32;
  if (!wrapEl) {
    wrapEl = document.createElement("div");
    wrapEl.setAttribute("aria-hidden", "true");
    wrapEl.style.cssText = `position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;width:${TITLE_AVAILABLE}px;white-space:normal;overflow-wrap:break-word;`;
    document.body.appendChild(wrapEl);
  }
  wrapEl.style.font = font;
  wrapEl.style.lineHeight = "1.08";
  wrapEl.textContent = text;
  for (let size = 32; size >= 22; size -= 1) {
    wrapEl.style.fontSize = `${size}px`;
    const height = wrapEl.getBoundingClientRect().height;
    if (height <= size * 1.08 * 2 + 1) return size;
  }
  return 22;
}

function fitCardText(card, style) {
  const titleEl = card.querySelector(".inv-title");
  const toEl = card.querySelector(".inv-to");
  const msgEl = card.querySelector(".inv-msg");
  const signNameEl = card.querySelector(".inv-sign-name");
  if (titleEl) {
    const title = (titleEl.textContent || "").trim();
    titleEl.classList.remove("is-nowrap", "is-wrap");
    titleEl.style.fontSize = "";
    if (title) {
      const font = TITLE_FONTS[style] || TITLE_FONTS.emerald;
      const width = measureTextWidth(title, font);
      const fitted = width > 0 ? Math.floor((36 * TITLE_AVAILABLE) / width) : 0;
      if (fitted >= TITLE_MIN_ONELINE) {
        titleEl.classList.add("is-nowrap");
        titleEl.style.fontSize = `${Math.min(38, fitted)}px`;
      } else {
        titleEl.classList.add("is-wrap");
        titleEl.style.fontSize = `${fitWrappedTitle(title, font)}px`;
      }
    }
  }
  if (toEl) {
    const recipient = (toEl.textContent || "").trim();
    toEl.style.fontSize = "";
    if (recipient) {
      const width = measureTextWidth(recipient, TO_FONT);
      const fitted = width > 0 ? Math.floor((21 * TITLE_AVAILABLE) / width) : 21;
      if (fitted < 21) toEl.style.fontSize = `${Math.max(14, fitted)}px`;
    }
  }
  if (msgEl) {
    const message = (msgEl.textContent || "").trim();
    msgEl.classList.remove("is-short");
    if (message && measureTextWidth(message, MESSAGE_FONT) <= MESSAGE_AVAILABLE) {
      msgEl.classList.add("is-short");
    }
  }
  if (signNameEl) {
    const signer = (signNameEl.textContent || "").trim();
    signNameEl.style.fontSize = "";
    if (signer) {
      const leadW = measureTextWidth("Thân mến,", SIGN_LEAD_FONT);
      const nameW = measureTextWidth(signer, SIGN_NAME_FONT);
      if (nameW > 0 && leadW + 7 + nameW > TITLE_AVAILABLE) {
        const fitted = Math.floor((27 * TITLE_AVAILABLE) / nameW);
        if (fitted < 27) signNameEl.style.fontSize = `${Math.max(15, fitted)}px`;
      }
    }
  }
}

export function applyInviteCard(card, invocation, options = {}) {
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
    </div>
    ${
      options.cta
        ? `<button type="button" class="inv-cta" data-invite-cta>
            <span class="inv-cta-label">Mở cây thông ký ức</span>
            <i data-lucide="arrow-right" class="ui-icon" aria-hidden="true"></i>
          </button>`
        : ""
    }`;
  card.querySelector(".inv-kicker").textContent = KICKERS[style] || KICKERS.velvet;
  card.querySelector(".inv-title").textContent = inv.title;
  card.querySelector(".inv-to em").textContent = inv.to;
  card.querySelector(".inv-msg").textContent = inv.message;
  card.querySelector(".inv-sign-name").textContent = inv.from;
  fitCardText(card, style);
  if (document.fonts && document.fonts.status !== "loaded") {
    document.fonts.ready.then(() => {
      if (card.isConnected) fitCardText(card, style);
    });
  }
  return card;
}

export function createInviteCard(invitation, options = {}) {
  const card = document.createElement("article");
  card.setAttribute("aria-label", "Thiệp mời Giáng Sinh");
  return applyInviteCard(card, invitation, options);
}

