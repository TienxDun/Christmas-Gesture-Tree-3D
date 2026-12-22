// Pure YouTube URL parsing, track sanitization, localStorage persistence, and oEmbed metadata lookup

export const YT_TRACKS_STORAGE_KEY = "christmas-tree-yt-tracks-v1";
export const MAX_YT_TRACKS = 20;
export const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
export const YT_TRACK_ID_RE = /^yt-[a-zA-Z0-9_-]{11}$/;

const BARE_YT_PREFIX_RE = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i;
const MAX_TITLE_LEN = 100;
const MAX_SUBTITLE_LEN = 80;

function trimText(value, maxLen) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, maxLen);
}

export function isValidYouTubeId(id) {
  return typeof id === "string" && YT_ID_RE.test(id);
}

export function parseYouTubeVideoId(input) {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw) return null;

  if (YT_ID_RE.test(raw)) {
    return raw;
  }

  let candidateUrl = raw;
  if (!/^https?:\/\//i.test(candidateUrl) && BARE_YT_PREFIX_RE.test(candidateUrl)) {
    candidateUrl = `https://${candidateUrl}`;
  }

  let parsed;
  try {
    parsed = new URL(candidateUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isShortHost = host === "youtu.be";
  const isYouTubeHost = host === "youtube.com" || host.endsWith(".youtube.com");
  if (!isShortHost && !isYouTubeHost) {
    return null;
  }

  let id = null;
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (isShortHost) {
    id = segments[0] || null;
  } else if (parsed.pathname === "/watch" || parsed.pathname === "/watch/") {
    id = parsed.searchParams.get("v");
  } else if (segments.length >= 2 && ["shorts", "embed", "live", "v"].includes(segments[0].toLowerCase())) {
    id = segments[1];
  } else {
    id = parsed.searchParams.get("v");
  }

  return isValidYouTubeId(id) ? id : null;
}

export function sanitizeYouTubeTracks(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const videoId = isValidYouTubeId(item.videoId)
      ? item.videoId
      : parseYouTubeVideoId(typeof item.id === "string" && item.id.startsWith("yt-") ? item.id.slice(3) : "");
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const title = trimText(item.title, MAX_TITLE_LEN) || `YouTube · ${videoId}`;
    const subtitle = trimText(item.subtitle, MAX_SUBTITLE_LEN) || "YouTube";

    out.push({
      id: `yt-${videoId}`,
      videoId,
      title,
      subtitle,
      source: "youtube",
    });

    if (out.length >= MAX_YT_TRACKS) break;
  }

  return out;
}

function getDefaultStorage() {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadYouTubeTracks(storage = getDefaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(YT_TRACKS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeYouTubeTracks(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveYouTubeTracks(tracks, storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    const clean = sanitizeYouTubeTracks(tracks);
    storage.setItem(YT_TRACKS_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export async function fetchYouTubeMeta(videoId, timeoutMs = 3500) {
  const fallback = {
    title: `YouTube · ${videoId}`,
    subtitle: "YouTube",
  };
  if (!isValidYouTubeId(videoId) || typeof fetch !== "function") {
    return fallback;
  }

  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // Ignore abort errors
        }
      }, timeoutMs)
    : null;

  try {
    const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&format=json`;
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return fallback;
    const data = await res.json();
    const title = trimText(data?.title, MAX_TITLE_LEN) || fallback.title;
    const author = trimText(data?.author_name, MAX_SUBTITLE_LEN - 10);
    const subtitle = author ? `YouTube · ${author}` : "YouTube";
    return { title, subtitle };
  } catch {
    return fallback;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
