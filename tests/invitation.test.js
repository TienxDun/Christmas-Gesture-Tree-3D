import test from "node:test";
import assert from "node:assert/strict";
import {
  INVITATION_STYLES,
  INVITATION_LIMITS,
  INVITATION_DEFAULTS,
  isInvitationStyle,
  clampInvitationText,
  normalizeInvitation,
  invitationForDisplay,
} from "../src/invitation.js";
import { decodeShareAlbum, decodeShareRecord } from "../src/shareCodec.js";
import { SHARE_UPLOAD_ENDPOINT } from "../src/shareConfig.js";

const ORIGIN = new URL(SHARE_UPLOAD_ENDPOINT).origin;
const VALID_URL = `${ORIGIN}/i/${"a".repeat(32)}`;

test("invitation styles list four independent styles with unique ids", () => {
  assert.equal(INVITATION_STYLES.length, 4);
  assert.deepEqual(
    INVITATION_STYLES.map((style) => style.id),
    ["velvet", "emerald", "rose", "aurora"]
  );
  for (const style of INVITATION_STYLES) {
    assert.ok(style.name.length > 0);
    assert.equal(style.swatches.length, 3);
  }
  assert.equal(isInvitationStyle("velvet"), true);
  assert.equal(isInvitationStyle("aurora"), true);
  assert.equal(isInvitationStyle("gold"), false);
  assert.equal(isInvitationStyle(null), false);
});

test("normalizeInvitation clamps text, strips whitespace, and falls back to velvet", () => {
  const normalized = normalizeInvitation({
    style: "unknown",
    to: "  Minh   Anh  ",
    title: "T".repeat(80),
    message: "Chúc   mừng\nGiáng sinh",
    from: "F".repeat(80),
  });
  assert.equal(normalized.style, "velvet");
  assert.equal(normalized.to, "Minh Anh");
  assert.equal(normalized.title.length, INVITATION_LIMITS.title);
  assert.equal(normalized.message, "Chúc mừng Giáng sinh");
  assert.equal(normalized.from.length, INVITATION_LIMITS.from);

  assert.equal(normalizeInvitation(null), null);
  assert.equal(normalizeInvitation("nope"), null);
  assert.equal(normalizeInvitation({ style: "rose", to: "   ", message: "" }), null);
  assert.equal(normalizeInvitation({ style: "rose", to: "Minh" }).style, "rose");
});

test("invitationForDisplay fills empty fields with gentle defaults", () => {
  const display = invitationForDisplay({ style: "emerald", title: "" });
  assert.equal(display.style, "emerald");
  assert.equal(display.to, "bạn");
  assert.equal(display.title, INVITATION_DEFAULTS.title);
  assert.equal(display.message, INVITATION_DEFAULTS.message);
  assert.equal(display.from, "Một người bạn");

  const fallback = invitationForDisplay(null);
  assert.deepEqual(fallback, {
    style: INVITATION_DEFAULTS.style,
    to: "bạn",
    title: INVITATION_DEFAULTS.title,
    message: INVITATION_DEFAULTS.message,
    from: "Một người bạn",
  });
});

test("clampInvitationText ignores non-strings", () => {
  assert.equal(clampInvitationText(null, 10), "");
  assert.equal(clampInvitationText(42, 10), "");
  assert.equal(clampInvitationText("  a   b  ", 10), "a b");
});

test("decodeShareRecord reads the optional invitation block alongside photos", () => {
  const raw = {
    v: 2,
    p: [{ i: VALID_URL, t: "Thư", d: "24.12.2025", w: "Chúc vui" }],
    inv: { style: "rose", to: "Minh", title: "Mời bạn", message: "Ghé cây thông nhé", from: "An" },
  };
  const record = decodeShareRecord(raw);
  assert.deepEqual(record.items, [{ imageUrl: VALID_URL, title: "Thư", date: "24.12.2025", wish: "Chúc vui" }]);
  assert.deepEqual(record.invitation, {
    style: "rose",
    to: "Minh",
    title: "Mời bạn",
    message: "Ghé cây thông nhé",
    from: "An",
  });

  const plain = decodeShareRecord({ v: 2, p: [{ i: VALID_URL, t: "", d: "", w: "" }] });
  assert.equal(plain.invitation, null);
  assert.deepEqual(decodeShareAlbum({ v: 2, p: [{ i: VALID_URL, t: "", d: "", w: "" }] }).length, 1);

  assert.equal(decodeShareRecord({ v: 2, p: [] }), null);
  assert.equal(decodeShareRecord(null), null);
  assert.equal(decodeShareRecord({ v: 2, p: [{ i: VALID_URL }], inv: { to: "  " } }).invitation, null);
});
