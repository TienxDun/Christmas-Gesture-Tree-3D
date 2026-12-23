import test from "node:test";
import assert from "node:assert/strict";
import {
  isShareImageUrl,
  encodeSharePayload,
  decodeSharePayload,
  decodeShareAlbum,
  parseShareTokenFromHash,
  parseShareCodeFromHash,
  buildShareLink,
  buildShortShareLink,
  MAX_SHARE_PHOTOS,
} from "../src/shareCodec.js";
import { SHARE_UPLOAD_ENDPOINT } from "../src/shareConfig.js";

const ORIGIN = new URL(SHARE_UPLOAD_ENDPOINT).origin;
const PHOTO_ID = "0123456789abcdef0123456789abcdef";
const VALID_URL = `${ORIGIN}/i/${PHOTO_ID}`;
const SECOND_URL = `${ORIGIN}/i/${"b".repeat(32)}`;
const THIRD_URL = `${ORIGIN}/i/${"c".repeat(32)}`;

function photo(imageUrl, extra = {}) {
  return { imageUrl, title: "Kỷ niệm", date: "24.12.2025", wish: "Chúc mừng Giáng sinh", ...extra };
}

function encodeRaw(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}

test("isShareImageUrl accepts only the share Worker's https photo URLs", () => {
  assert.ok(SHARE_UPLOAD_ENDPOINT.startsWith("https://"));
  assert.equal(isShareImageUrl(VALID_URL), true);
  assert.equal(isShareImageUrl(`${ORIGIN}/i/${"f".repeat(32)}`), true);
  assert.equal(isShareImageUrl(VALID_URL.replace("https:", "http:")), false);
  assert.equal(isShareImageUrl("https://files.catbox.moe/ab12cd.jpg"), false);
  assert.equal(isShareImageUrl(`https://example.com/i/${PHOTO_ID}`), false);
  assert.equal(isShareImageUrl(`${ORIGIN}/i/`), false);
  assert.equal(isShareImageUrl(`${ORIGIN}/i/short`), false);
  assert.equal(isShareImageUrl(`${ORIGIN}/i/${PHOTO_ID.toUpperCase()}`), false);
  assert.equal(isShareImageUrl(`${ORIGIN}/other/${PHOTO_ID}`), false);
  assert.equal(isShareImageUrl(`${VALID_URL}?x=1`), false);
  assert.equal(isShareImageUrl(`${VALID_URL}#top`), false);
  assert.equal(isShareImageUrl(`https://user:pass@${new URL(ORIGIN).host}/i/${PHOTO_ID}`), false);
  assert.equal(isShareImageUrl("not a url"), false);
  assert.equal(isShareImageUrl(""), false);
  assert.equal(isShareImageUrl(null), false);
  assert.equal(isShareImageUrl(`${ORIGIN}/i/${"a".repeat(600)}`), false);
});

test("encodeSharePayload and decodeSharePayload round-trip one photo", () => {
  const single = photo(VALID_URL);
  const token = encodeSharePayload([single]);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeSharePayload(token), [single]);

  const raw = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
  assert.deepEqual(raw, {
    v: 2,
    p: [{ i: VALID_URL, t: single.title, d: single.date, w: single.wish }],
  });
});

test("encodeSharePayload and decodeSharePayload round-trip a multi-photo album with Vietnamese text", () => {
  const album = [
    photo(VALID_URL, {
      title: "Mùa đông năm ấy bên gia đình",
      date: "24.12.2025",
      wish: "Giáng sinh an lành và thật nhiều niềm vui!",
    }),
    photo(SECOND_URL, { title: "Ly cacao nóng", date: "18.12.2025", wish: "" }),
    photo(THIRD_URL, { title: "Pháo hoa đêm giao mùa", date: "", wish: "Chúc năm mới rực rỡ" }),
  ];
  const token = encodeSharePayload(album);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeSharePayload(token), album);

  const raw = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
  assert.equal(raw.v, 2);
  assert.equal(raw.p.length, 3);
  assert.deepEqual(raw.p[1], { i: SECOND_URL, t: "Ly cacao nóng", d: "18.12.2025", w: "" });
});

test("decodeSharePayload still reads old single-photo v1 links", () => {
  const token = encodeRaw({ v: 1, i: VALID_URL, t: "Ảnh cũ", d: "24.12.2025", w: "Lời chúc cũ" });
  assert.deepEqual(decodeSharePayload(token), [
    { imageUrl: VALID_URL, title: "Ảnh cũ", date: "24.12.2025", wish: "Lời chúc cũ" },
  ]);
});

test("encodeSharePayload clamps long text and rejects empty or unsupported albums", () => {
  const token = encodeSharePayload([
    photo(VALID_URL, { title: "T".repeat(80), wish: "W".repeat(400) }),
    photo(SECOND_URL, { title: "", wish: "" }),
  ]);
  const decoded = decodeSharePayload(token);
  assert.equal(decoded[0].title.length, 48);
  assert.equal(decoded[0].wish.length, 180);
  assert.equal(decoded[1].title, "Kỷ niệm Giáng sinh");

  assert.throws(() => encodeSharePayload([]));
  assert.throws(() => encodeSharePayload(null));
  assert.throws(() => encodeSharePayload([photo("https://evil.example/x.jpg")]));
  assert.throws(() => encodeSharePayload([photo(VALID_URL), photo(VALID_URL.replace("https:", "http:"))]));
  assert.throws(
    () => encodeSharePayload(Array.from({ length: MAX_SHARE_PHOTOS + 1 }, () => photo(VALID_URL))),
    /tối đa/
  );
});

test("a full album of 20 photos with long wishes fits in one link", () => {
  const wish =
    "Chúc bạn một mùa Giáng sinh an lành, thật nhiều niềm vui và tiếng cười bên những người thân yêu nhé!".repeat(2).slice(0, 180);
  const album = Array.from({ length: 20 }, (_, idx) =>
    photo(`${ORIGIN}/i/${(idx + 1).toString(16).padStart(32, "0")}`, {
      title: "Kỷ niệm Giáng sinh của gia đình năm ấy",
      wish,
    })
  );
  const token = encodeSharePayload(album);
  assert.ok(token.length > 4096);
  const decoded = decodeSharePayload(token);
  assert.equal(decoded.length, 20);
  assert.equal(decoded[19].wish, wish);
});

test("decodeSharePayload rejects malformed tokens and payloads", () => {
  assert.equal(decodeSharePayload(""), null);
  assert.equal(decodeSharePayload(null), null);
  assert.equal(decodeSharePayload("bad token!"), null);
  assert.equal(decodeSharePayload("a".repeat(70000)), null);

  assert.equal(decodeSharePayload(encodeRaw({ v: 3, i: VALID_URL })), null);
  assert.equal(decodeSharePayload(encodeRaw({ v: 1, i: "https://example.com/x.jpg" })), null);
  assert.equal(decodeSharePayload(encodeRaw({ v: 2, p: [] })), null);
  assert.equal(decodeSharePayload(encodeRaw({ v: 2, p: "nope" })), null);
  assert.equal(decodeSharePayload(encodeRaw({ v: 2, p: [null] })), null);
  assert.equal(
    decodeSharePayload(encodeRaw({ v: 2, p: [{ i: VALID_URL }, { i: "https://example.com/x.jpg" }] })),
    null
  );
  assert.equal(
    decodeSharePayload(encodeRaw({ v: 2, p: Array.from({ length: MAX_SHARE_PHOTOS + 1 }, () => ({ i: VALID_URL })) })),
    null
  );
  assert.equal(decodeSharePayload(Buffer.from("hello world", "utf8").toString("base64url")), null);
});

test("parseShareTokenFromHash extracts the share param only", () => {
  assert.equal(parseShareTokenFromHash("#share=abc123"), "abc123");
  assert.equal(parseShareTokenFromHash("#foo=bar&share=tok_1"), "tok_1");
  assert.equal(parseShareTokenFromHash("#share="), null);
  assert.equal(parseShareTokenFromHash("#other=1"), null);
  assert.equal(parseShareTokenFromHash("#s=bdcd08eaa617"), null);
  assert.equal(parseShareTokenFromHash(""), null);
  assert.equal(parseShareTokenFromHash(null), null);
});

test("parseShareCodeFromHash accepts only short lowercase hex share codes", () => {
  assert.equal(parseShareCodeFromHash("#s=bdcd08eaa617"), "bdcd08eaa617");
  assert.equal(parseShareCodeFromHash("#foo=1&s=0123456789ab"), "0123456789ab");
  assert.equal(parseShareCodeFromHash("#s=BDCD08EAA617"), null);
  assert.equal(parseShareCodeFromHash("#s=abc"), null);
  assert.equal(parseShareCodeFromHash(`#s=${"a".repeat(13)}`), null);
  assert.equal(parseShareCodeFromHash("#share=abc123"), null);
  assert.equal(parseShareCodeFromHash("#s="), null);
  assert.equal(parseShareCodeFromHash(""), null);
  assert.equal(parseShareCodeFromHash(null), null);
});

test("buildShortShareLink creates a compact #s= link that round-trips", () => {
  const link = buildShortShareLink("https://tienxdun.github.io/Christmas-Gesture-Tree-3D/", "bdcd08eaa617");
  assert.equal(link, "https://tienxdun.github.io/Christmas-Gesture-Tree-3D/#s=bdcd08eaa617");
  assert.equal(parseShareCodeFromHash(new URL(link).hash), "bdcd08eaa617");
  assert.equal(parseShareTokenFromHash(new URL(link).hash), null);

  const replaced = buildShortShareLink("https://example.test/app/#s=oldcode00000", "0123456789ab");
  assert.equal(replaced, "https://example.test/app/#s=0123456789ab");

  assert.throws(() => buildShortShareLink("https://example.test/", "short"));
  assert.throws(() => buildShortShareLink("https://example.test/", "BDCD08EAA617"));
  assert.throws(() => buildShortShareLink("https://example.test/", null));
});

test("decodeShareAlbum validates raw album JSON fetched from the Worker", () => {
  const raw = { v: 2, p: [{ i: VALID_URL, t: "Thư", d: "24.12.2025", w: "Chúc vui" }] };
  assert.deepEqual(decodeShareAlbum(raw), [
    { imageUrl: VALID_URL, title: "Thư", date: "24.12.2025", wish: "Chúc vui" },
  ]);
  assert.deepEqual(decodeShareAlbum({ v: 1, i: VALID_URL, t: "Ảnh cũ", d: "", w: "" }), [
    { imageUrl: VALID_URL, title: "Ảnh cũ", date: "", wish: "" },
  ]);
  assert.equal(decodeShareAlbum(null), null);
  assert.equal(decodeShareAlbum("nope"), null);
  assert.equal(decodeShareAlbum({ v: 3, p: [] }), null);
  assert.equal(decodeShareAlbum({ v: 2, p: [] }), null);
  assert.equal(decodeShareAlbum({ v: 2, p: [null] }), null);
  assert.equal(decodeShareAlbum({ v: 2, p: [{ i: "https://evil.example/i/" + "a".repeat(32) }] }), null);
  assert.equal(
    decodeShareAlbum({ v: 2, p: Array.from({ length: MAX_SHARE_PHOTOS + 1 }, () => ({ i: VALID_URL })) }),
    null
  );
});

test("buildShareLink puts the album payload in the hash and round-trips through parseShareTokenFromHash", () => {
  const album = [
    photo(VALID_URL, { title: "Kỷ niệm", date: "25.12.2025", wish: "Chúc mừng Giáng sinh" }),
    photo(SECOND_URL, { title: "Ảnh hai", date: "", wish: "" }),
  ];
  const link = buildShareLink("https://tienxdun.github.io/Christmas-Gesture-Tree-3D/", album);
  assert.ok(link.startsWith("https://tienxdun.github.io/Christmas-Gesture-Tree-3D/#share="));

  const token = parseShareTokenFromHash(new URL(link).hash);
  assert.deepEqual(decodeSharePayload(token), album);

  const replaced = buildShareLink("https://tienxdun.github.io/app/#share=old", [
    photo(VALID_URL, { title: "A", date: "", wish: "" }),
  ]);
  assert.equal(replaced.includes("#share=old"), false);
  assert.equal(decodeSharePayload(parseShareTokenFromHash(new URL(replaced).hash))[0].title, "A");
});
