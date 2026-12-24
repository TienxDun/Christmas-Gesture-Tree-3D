// Browser I/O for photo sharing: upload through the Worker and load shared photos back.

import { isShareImageUrl, decodeShareRecord, SHARE_CODE_RE, MAX_SHARE_PHOTOS } from "./shareCodec.js?v=share8";
import { SHARE_UPLOAD_ENDPOINT } from "./shareConfig.js?v=share5";
import { normalizeInvitation } from "./invitation.js?v=inv1";

export function dataUrlToBlob(dataUrl) {
  const match = typeof dataUrl === "string" ? dataUrl.match(/^data:([^;,]+)?(;base64)?,(.*)$/) : null;
  if (!match) throw new Error("Ảnh này chưa có dữ liệu để chia sẻ.");
  const mime = match[1] || "image/jpeg";
  const isBase64 = Boolean(match[2]);
  const payload = match[3];
  if (!isBase64) return new Blob([decodeURIComponent(payload)], { type: mime });
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

const UPLOAD_ENDPOINT_RE = /^(https:\/\/.+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?)$/;

function assertEndpoint(endpoint) {
  if (typeof endpoint !== "string" || !UPLOAD_ENDPOINT_RE.test(endpoint)) {
    throw new Error("Chưa bật chia sẻ — bạn cần triển khai Worker chia sẻ trước.");
  }
}

export async function uploadSharePhoto(imageDataUrl, endpoint = SHARE_UPLOAD_ENDPOINT, fetchImpl = fetch) {
  assertEndpoint(endpoint);
  const form = new FormData();
  form.append("file", dataUrlToBlob(imageDataUrl), "ky-niem-giang-sinh.jpg");
  let res;
  try {
    res = await fetchImpl(endpoint, { method: "POST", body: form });
  } catch {
    throw new Error("Không kết nối được máy chủ chia sẻ, bạn kiểm tra mạng rồi thử lại nhé.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data || !isShareImageUrl(data.url)) {
    throw new Error("Máy chủ chia sẻ chưa tải được ảnh lên, bạn thử lại nhé.");
  }
  return data.url;
}

export async function uploadShareAlbum(items, { endpoint = SHARE_UPLOAD_ENDPOINT, fetchImpl = fetch, onProgress } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Chưa có ảnh nào để chia sẻ.");
  }
  const uploaded = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index] || {};
    const imageUrl = await uploadSharePhoto(item.imageDataUrl, endpoint, fetchImpl);
    uploaded.push({
      imageUrl,
      title: item.title || "",
      date: item.date || "",
      wish: item.wish || "",
    });
    if (typeof onProgress === "function") onProgress(index + 1, items.length);
  }
  return uploaded;
}

export async function createShareAlbum(items, { endpoint = SHARE_UPLOAD_ENDPOINT, fetchImpl = fetch, invitation = null } = {}) {
  assertEndpoint(endpoint);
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
    return {
      i: item.imageUrl,
      t: typeof item.title === "string" ? item.title : "",
      d: typeof item.date === "string" ? item.date : "",
      w: typeof item.wish === "string" ? item.wish : "",
    };
  });
  const body = { v: 2, p: photos };
  const inv = invitation ? normalizeInvitation(invitation) : null;
  if (inv) body.inv = inv;
  const base = endpoint.replace(/\/+$/, "");
  let res;
  try {
    res = await fetchImpl(`${base}/s`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Không kết nối được máy chủ chia sẻ, bạn kiểm tra mạng rồi thử lại nhé.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data || typeof data.code !== "string" || !SHARE_CODE_RE.test(data.code)) {
    throw new Error("Máy chủ chia sẻ chưa tạo được link ngắn, bạn thử lại nhé.");
  }
  return data.code;
}

async function fetchAlbumRecord(code, { endpoint = SHARE_UPLOAD_ENDPOINT, fetchImpl = fetch } = {}) {
  assertEndpoint(endpoint);
  if (typeof code !== "string" || !SHARE_CODE_RE.test(code)) {
    throw new Error("Link chia sẻ không hợp lệ.");
  }
  const base = endpoint.replace(/\/+$/, "");
  let res;
  try {
    res = await fetchImpl(`${base}/s/${code}`, { method: "GET" });
  } catch {
    throw new Error("Không kết nối được máy chủ chia sẻ, bạn kiểm tra mạng rồi thử lại nhé.");
  }
  if (res.status === 404) {
    throw new Error("Link chia sẻ không tồn tại hoặc đã bị xoá.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new Error("Không tải được nội dung chia sẻ, bạn thử lại nhé.");
  }
  const record = decodeShareRecord(data);
  if (!record) {
    throw new Error("Link chia sẻ không hợp lệ.");
  }
  return record;
}

export async function fetchShareRecord(code, options = {}) {
  return fetchAlbumRecord(code, options);
}

export async function fetchShareAlbum(code, options = {}) {
  const record = await fetchAlbumRecord(code, options);
  return record.items;
}

export function loadSharedImage(url, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    if (!isShareImageUrl(url)) {
      reject(new Error("Link chia sẻ không hợp lệ."));
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Hết thời gian tải ảnh được chia sẻ."));
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error("Không tải được ảnh được chia sẻ."));
    };
    img.src = url;
  });
}

export function memoryFromSharePayload(payload, img, index = 0) {
  return {
    id: `shared-photo-${index}`,
    title: payload.title,
    date: payload.date,
    wish: payload.wish,
    img,
    isUser: true,
  };
}
