// Cloudflare Worker: stores shared photos and short share albums in Workers KV (binding PHOTOS)
// and serves them back publicly so a share link can open the photo on the 3D tree.

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const SITE_ORIGIN = "https://tienxdun.github.io";
const LOCALHOST_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const PHOTO_PATH_RE = /^\/i\/([a-f0-9]{32})$/;
const SHARE_PATH_RE = /^\/s\/([a-f0-9]{12})$/;
const PHOTO_KEY_PREFIX = "photo:";
const SHARE_KEY_PREFIX = "share:";
const MAX_SHARE_PHOTOS = 40;
const MAX_ALBUM_BYTES = 64 * 1024;
const CODE_BYTES = 6;
const INVITATION_STYLES = ["velvet", "emerald", "rose", "aurora"];
const INVITATION_LIMITS = { to: 24, title: 40, message: 180, from: 24 };

function isAllowedOrigin(origin) {
  return origin === SITE_ORIGIN || LOCALHOST_RE.test(origin);
}

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
  if (isAllowedOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  else headers["Access-Control-Allow-Origin"] = SITE_ORIGIN;
  return headers;
}

function jsonResponse(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

function sniffImageType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return "";
}

function newShareCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_BYTES));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function clampText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function normalizeAlbum(raw, workerOrigin) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.p)) return null;
  if (raw.p.length === 0 || raw.p.length > MAX_SHARE_PHOTOS) return null;
  const photos = [];
  for (const item of raw.p) {
    if (!item || typeof item !== "object" || typeof item.i !== "string") return null;
    let parsed;
    try {
      parsed = new URL(item.i);
    } catch {
      return null;
    }
    if (parsed.origin !== workerOrigin || parsed.search || parsed.hash) return null;
    const match = PHOTO_PATH_RE.exec(parsed.pathname);
    if (!match) return null;
    photos.push({
      i: `${workerOrigin}/i/${match[1]}`,
      t: clampText(item.t, 80),
      d: clampText(item.d, 32),
      w: clampText(item.w, 240),
    });
  }
  return photos;
}

function normalizeInvitation(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const invitation = {
    style: INVITATION_STYLES.includes(raw.style) ? raw.style : "velvet",
    to: clampText(raw.to, INVITATION_LIMITS.to),
    title: clampText(raw.title, INVITATION_LIMITS.title),
    message: clampText(raw.message, INVITATION_LIMITS.message),
    from: clampText(raw.from, INVITATION_LIMITS.from),
  };
  if (!invitation.to && !invitation.title && !invitation.message && !invitation.from) return null;
  return invitation;
}

async function servePhoto(request, env, id) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "method_not_allowed" }, 405, headers);
  }
  if (!env.PHOTOS) {
    return jsonResponse({ error: "storage_unavailable" }, 500, headers);
  }
  const stored = await env.PHOTOS.getWithMetadata(PHOTO_KEY_PREFIX + id, { type: "arrayBuffer" });
  if (!stored || !stored.value) {
    return jsonResponse({ error: "not_found" }, 404, headers);
  }
  const imageHeaders = {
    "Content-Type": (stored.metadata && stored.metadata.type) || "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  };
  return new Response(request.method === "HEAD" ? null : stored.value, { status: 200, headers: imageHeaders });
}

async function createShare(request, env, origin, headers) {
  if (!isAllowedOrigin(origin)) {
    return jsonResponse({ error: "origin_not_allowed" }, 403, headers);
  }
  if (!env.PHOTOS) {
    return jsonResponse({ error: "storage_unavailable" }, 500, headers);
  }
  let raw;
  let text;
  try {
    text = await request.text();
  } catch {
    return jsonResponse({ error: "invalid_album" }, 400, headers);
  }
  if (text.length > MAX_ALBUM_BYTES) {
    return jsonResponse({ error: "album_too_large" }, 413, headers);
  }
  try {
    raw = JSON.parse(text);
  } catch {
    return jsonResponse({ error: "invalid_album" }, 400, headers);
  }
  const workerOrigin = new URL(request.url).origin;
  const photos = normalizeAlbum(raw, workerOrigin);
  if (!photos) {
    return jsonResponse({ error: "invalid_album" }, 400, headers);
  }
  const code = newShareCode();
  const record = { v: 2, p: photos };
  const invitation = normalizeInvitation(raw.inv);
  if (invitation) record.inv = invitation;
  await env.PHOTOS.put(SHARE_KEY_PREFIX + code, JSON.stringify(record));
  return jsonResponse({ code }, 200, headers);
}

async function serveShare(request, env, code) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "method_not_allowed" }, 405, headers);
  }
  if (!env.PHOTOS) {
    return jsonResponse({ error: "storage_unavailable" }, 500, headers);
  }
  const stored = await env.PHOTOS.getWithMetadata(SHARE_KEY_PREFIX + code, { type: "text" });
  if (!stored || !stored.value) {
    return jsonResponse({ error: "not_found" }, 404, headers);
  }
  const albumHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  };
  return new Response(request.method === "HEAD" ? null : stored.value, { status: 200, headers: albumHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const photoMatch = PHOTO_PATH_RE.exec(url.pathname);
    if (photoMatch) {
      return servePhoto(request, env, photoMatch[1]);
    }

    const shareMatch = SHARE_PATH_RE.exec(url.pathname);
    if (shareMatch) {
      return serveShare(request, env, shareMatch[1]);
    }

    const headers = corsHeaders(origin);
    if (url.pathname === "/s") {
      if (request.method !== "POST") {
        return jsonResponse({ error: "method_not_allowed" }, 405, headers);
      }
      return createShare(request, env, origin, headers);
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "method_not_allowed" }, 405, headers);
    }
    if (!isAllowedOrigin(origin)) {
      return jsonResponse({ error: "origin_not_allowed" }, 403, headers);
    }
    if (!env.PHOTOS) {
      return jsonResponse({ error: "storage_unavailable" }, 500, headers);
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return jsonResponse({ error: "invalid_form" }, 400, headers);
    }

    const file = form.get("file");
    if (!file || typeof file === "string") {
      return jsonResponse({ error: "missing_file" }, 400, headers);
    }
    if (!file.type || !file.type.startsWith("image/")) {
      return jsonResponse({ error: "not_an_image" }, 415, headers);
    }
    if (file.size === 0) {
      return jsonResponse({ error: "empty_file" }, 400, headers);
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return jsonResponse({ error: "file_too_large" }, 413, headers);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImageType(bytes);
    if (!type) {
      return jsonResponse({ error: "not_an_image" }, 415, headers);
    }

    const id = crypto.randomUUID().replace(/-/g, "");
    await env.PHOTOS.put(PHOTO_KEY_PREFIX + id, bytes, { metadata: { type } });
    return jsonResponse({ url: `${url.origin}/i/${id}` }, 200, headers);
  },
};
