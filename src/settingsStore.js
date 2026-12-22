// Pure validated settings persistence helpers (localStorage with safe fallbacks)

export const SETTINGS_STORAGE_KEY = "christmas-tree-settings-v1";
export const LEGACY_SFX_KEY = "christmas-sfx-enabled";

const ALLOWED_THEMES = new Set(["luxury-gold", "rose-crystal", "aurora-frost", "cozy-polaroid"]);
const ALLOWED_LAYOUTS = new Set(["galaxy", "saturn", "helix", "sphere"]);
const ALLOWED_MODES = new Set(["tree", "nebula"]);
const ALLOWED_QUALITY = new Set(["high", "eco"]);
const ALLOWED_TABS = new Set(["tree", "music", "gestures"]);
const YT_TRACK_ID_RE = /^yt-[a-zA-Z0-9_-]{11}$/;
const ALLOWED_TRACKS = new Set([
  "jingle-bells",
  "deck-the-halls",
  "we-wish-you",
  "joy-to-the-world",
  "up-on-the-housetop",
  "carol-of-the-bells",
]);

export const DEFAULT_SETTINGS = Object.freeze({
  theme: "cozy-polaroid",
  nebulaLayout: "sphere",
  mode: "tree",
  carouselVisible: true,
  qualityMode: "high",
  sfxEnabled: false,
  musicVolume: 72,
  trackId: "we-wish-you",
  drawerTab: "tree",
  cameraId: "",
});

export function sanitizeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const volNum = Number(src.musicVolume);
  const musicVolume = Number.isFinite(volNum)
    ? Math.max(0, Math.min(100, Math.round(volNum)))
    : DEFAULT_SETTINGS.musicVolume;

  return {
    theme: ALLOWED_THEMES.has(src.theme) ? src.theme : DEFAULT_SETTINGS.theme,
    nebulaLayout: ALLOWED_LAYOUTS.has(src.nebulaLayout) ? src.nebulaLayout : DEFAULT_SETTINGS.nebulaLayout,
    mode: ALLOWED_MODES.has(src.mode) ? src.mode : DEFAULT_SETTINGS.mode,
    carouselVisible: typeof src.carouselVisible === "boolean" ? src.carouselVisible : DEFAULT_SETTINGS.carouselVisible,
    qualityMode: ALLOWED_QUALITY.has(src.qualityMode) ? src.qualityMode : DEFAULT_SETTINGS.qualityMode,
    sfxEnabled: typeof src.sfxEnabled === "boolean" ? src.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
    musicVolume,
    trackId:
      ALLOWED_TRACKS.has(src.trackId) || (typeof src.trackId === "string" && YT_TRACK_ID_RE.test(src.trackId))
        ? src.trackId
        : DEFAULT_SETTINGS.trackId,
    drawerTab: ALLOWED_TABS.has(src.drawerTab) ? src.drawerTab : DEFAULT_SETTINGS.drawerTab,
    cameraId: typeof src.cameraId === "string" ? src.cameraId.trim().slice(0, 160) : "",
  };
}

function getDefaultStorage() {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function hasSavedQualityPreference(storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    const rawJson = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!rawJson) return false;
    const parsed = JSON.parse(rawJson);
    return Boolean(parsed && ALLOWED_QUALITY.has(parsed.qualityMode));
  } catch {
    return false;
  }
}

export function loadSettings(storage = getDefaultStorage()) {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const rawJson = storage.getItem(SETTINGS_STORAGE_KEY);
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      return sanitizeSettings(parsed);
    }
    // Migrate legacy standalone SFX toggle if present
    const legacySfx = storage.getItem(LEGACY_SFX_KEY);
    if (legacySfx !== null) {
      return sanitizeSettings({ sfxEnabled: legacySfx === "1" });
    }
    return { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage = getDefaultStorage()) {
  if (!storage) return false;
  try {
    const clean = sanitizeSettings(settings);
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
