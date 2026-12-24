// Pure helpers for share links: photo URL validation, compact payload encoding, hash parsing.

import { sanitizeMemory } from "./memoryStore.js?v=album2";
import { SHARE_UPLOAD_ENDPOINT } from "./shareConfig.js?v=share5";
import { normalizeInvitation } from "./invitation.js?v=inv1";

const PHOTO_PATH_RE = /^\/i\/[a-f0-9]{32}$/;
const LOCAL_HTTP_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_TOKEN_LENGTH = 65536;
const MAX_URL_LENGTH = 512;
export const MAX_SHARE_PHOTOS = 40;
export const SHARE_CODE_RE = /^[a-f0-9]{12}$/;

function shareWorkerOrigin() {
  if (typeof SHARE_UPLOAD_ENDPOINT !== "string" || !SHARE_UPLOAD_ENDPOINT) return "";
  let url;
  try {
    url = new URL(SHARE_UPLOAD_ENDPOINT);
  } catch {
    return "";
  }
  if (url.protocol === "https:" || LOCAL_HTTP_RE.test(url.origin)) return url.origin;
  return "";
}

export function isShareImageUrl(value) {
  if (typeof value !== "string" || !value || value.length > MAX_URL_LENGTH) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const origin = shareWorkerOrigin();
  if (!origin || url.origin !== origin) return false;
  if (url.username || url.password || url.search || url.hash) return false;
  return PHOTO_PATH_RE.test(url.pathname);
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(token) {
  const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (token.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeItem(imageUrl, title, date, wish) {
  if (!isShareImageUrl(imageUrl)) return null;
  const clean = sanitizeMemory({ id: "shared", title, date, wish });
  return { imageUrl, title: clean.title, date: clean.date, wish: clean.wish };
}

export function encodeSharePayload(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Chưa có ảnh nào để chia sẻ.");
  }
  if (items.length > MAX_SHARE_PHOTOS) {
    throw new Error(`Link chia sẻ chỉ chứa tối đa ${MAX_SHARE_PHOTOS} ảnh — bạn bớt ảnh rồi thử lại nhé.`);
  }
  const photos = items.map((item) => {
    if (!item || typeof item !== "object" || !isShareImageUrl(item.imageUrl)) {
      throw new Error("Ảnh chia sẻ không hợp lệ.");
    }
    const clean = sanitizeMemory({ id: "shared", title: item.title, date: item.date, wish: item.wish });
    return { i: item.imageUrl, t: clean.title, d: clean.date, w: clean.wish };
  });
  const json = JSON.stringify({ v: 2, p: photos });
  const token = bytesToBase64Url(new TextEncoder().encode(json));
  if (token.length > MAX_TOKEN_LENGTH) {
    throw new Error("Album quá lớn để gói vào một link — bạn bớt ảnh hoặc rút ngắn lời chúc nhé.");
  }
  return token;
}

function parseAlbum(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.v === 1) {
    const single = decodeItem(raw.i, raw.t, raw.d, raw.w);
    return single ? [single] : null;
  }
  if (raw.v !== 2 || !Array.isArray(raw.p)) return null;
  if (raw.p.length === 0 || raw.p.length > MAX_SHARE_PHOTOS) return null;
  const items = [];
  for (const entry of raw.p) {
    if (!entry || typeof entry !== "object") return null;
    const item = decodeItem(entry.i, entry.t, entry.d, entry.w);
    if (!item) return null;
    items.push(item);
  }
  return items;
}

export function decodeShareAlbum(raw) {
  const record = decodeShareRecord(raw);
  return record ? record.items : null;
}

export function decodeShareRecord(raw) {
  try {
    const items = parseAlbum(raw);
    if (!items) return null;
    const invitation = raw.v === 2 ? normalizeInvitation(raw.inv) : null;
    return { items, invitation };
  } catch {
    return null;
  }
}

export function decodeSharePayload(token) {
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(token));
    return parseAlbum(JSON.parse(json));
  } catch {
    return null;
  }
}

export function parseShareTokenFromHash(hash) {
  if (typeof hash !== "string" || !hash) return null;
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!body) return null;
  const token = new URLSearchParams(body).get("share");
  return token || null;
}

export function parseShareCodeFromHash(hash) {
  if (typeof hash !== "string" || !hash) return null;
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!body) return null;
  const code = new URLSearchParams(body).get("s");
  return code && SHARE_CODE_RE.test(code) ? code : null;
}

export function buildShareLink(baseUrl, items) {
  const token = encodeSharePayload(items);
  const base = String(baseUrl || "").split("#")[0];
  return `${base}#share=${token}`;
}

export function buildShortShareLink(baseUrl, code) {
  if (typeof code !== "string" || !SHARE_CODE_RE.test(code)) {
    throw new Error("Mã chia sẻ không hợp lệ.");
  }
  const base = String(baseUrl || "").split("#")[0];
  return `${base}#s=${code}`;
}
