import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  LEGACY_SFX_KEY,
  sanitizeSettings,
  loadSettings,
  saveSettings,
} from "../src/settingsStore.js";

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => Object.fromEntries(map),
  };
}

test("sanitizeSettings accepts valid preferences and rejects invalid values including temporary heart orbit", () => {
  const valid = sanitizeSettings({
    theme: "rose-crystal",
    nebulaLayout: "saturn",
    mode: "nebula",
    carouselVisible: false,
    qualityMode: "eco",
    sfxEnabled: false,
    musicVolume: 45.4,
    trackId: "deck-the-halls",
    drawerTab: "music",
    cameraId: "cam-usb-1",
  });
  assert.deepEqual(valid, {
    theme: "rose-crystal",
    nebulaLayout: "saturn",
    mode: "nebula",
    carouselVisible: false,
    qualityMode: "eco",
    sfxEnabled: false,
    musicVolume: 45,
    trackId: "deck-the-halls",
    drawerTab: "music",
    cameraId: "cam-usb-1",
  });

  const invalid = sanitizeSettings({
    theme: "neon-alien",
    nebulaLayout: "heart", // reserved for V-Heart gesture, never saved as default
    mode: "explode",
    carouselVisible: "yes",
    qualityMode: "ultra",
    sfxEnabled: 0,
    musicVolume: 250,
    trackId: "unknown-song",
    drawerTab: "settings",
    cameraId: 12345,
  });
  assert.equal(invalid.theme, DEFAULT_SETTINGS.theme);
  assert.equal(invalid.nebulaLayout, DEFAULT_SETTINGS.nebulaLayout);
  assert.equal(invalid.mode, DEFAULT_SETTINGS.mode);
  assert.equal(invalid.carouselVisible, DEFAULT_SETTINGS.carouselVisible);
  assert.equal(invalid.qualityMode, DEFAULT_SETTINGS.qualityMode);
  assert.equal(invalid.sfxEnabled, DEFAULT_SETTINGS.sfxEnabled);
  assert.equal(invalid.musicVolume, 100);
  assert.equal(invalid.trackId, DEFAULT_SETTINGS.trackId);
  assert.equal(invalid.drawerTab, DEFAULT_SETTINGS.drawerTab);
  assert.equal(invalid.cameraId, "");

  const longCameraId = sanitizeSettings({ cameraId: `  ${"a".repeat(200)}  ` });
  assert.equal(longCameraId.cameraId.length, 160);
});

test("loadSettings migrates legacy SFX key and round-trips saved JSON cleanly", () => {
  const legacyOff = createMockStorage({ [LEGACY_SFX_KEY]: "0" });
  const migratedOff = loadSettings(legacyOff);
  assert.equal(migratedOff.sfxEnabled, false);
  assert.equal(migratedOff.theme, DEFAULT_SETTINGS.theme);
  assert.equal(migratedOff.nebulaLayout, DEFAULT_SETTINGS.nebulaLayout);

  const legacyOn = createMockStorage({ [LEGACY_SFX_KEY]: "1" });
  assert.equal(loadSettings(legacyOn).sfxEnabled, true);

  const freshStore = createMockStorage();
  assert.equal(saveSettings({ ...DEFAULT_SETTINGS, theme: "aurora-frost", musicVolume: 33, carouselVisible: false }, freshStore), true);
  assert.ok(freshStore.getItem(SETTINGS_STORAGE_KEY));

  const reloaded = loadSettings(freshStore);
  assert.equal(reloaded.theme, "aurora-frost");
  assert.equal(reloaded.musicVolume, 33);
  assert.equal(reloaded.carouselVisible, false);

  const corruptStore = createMockStorage({ [SETTINGS_STORAGE_KEY]: "{not valid json" });
  assert.deepEqual(loadSettings(corruptStore), DEFAULT_SETTINGS);
});

test("sanitizeSettings accepts valid yt-<11chars> trackId and rejects malformed yt IDs", () => {
  assert.equal(sanitizeSettings({ trackId: "yt-dQw4w9WgXcQ" }).trackId, "yt-dQw4w9WgXcQ");
  assert.equal(sanitizeSettings({ trackId: "yt-invalid" }).trackId, DEFAULT_SETTINGS.trackId);
  assert.equal(sanitizeSettings({ trackId: "yt-dQw4w9WgXcQ!" }).trackId, DEFAULT_SETTINGS.trackId);
});
