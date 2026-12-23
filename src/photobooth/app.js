import { refreshIcons, setIcon } from "../icons.js";
import { normalizeVideoInputs, shouldShowCameraPicker, resolveCameraSelection } from "../cameraDevices.js";
import {
  LAYOUTS,
  THEMES,
  FILTERS,
  getLayoutById,
  getThemeById,
  getFilterById,
  formatShotDate,
} from "./presets.js?v=pb22";
import { renderPhotobooth, renderThumbnail, ensurePhotoboothFonts } from "./render.js?v=pb23";
import { detectContentRect } from "./crop.js";
import {
  SHOT_COUNT_OPTIONS,
  MAX_SHOTS,
  clampShotCount,
  prefixSlots,
  autoFillSlots,
  resizeSlots,
  placePhoto,
  swapSlots,
  slotNumberForPhoto,
} from "./slots.js?v=pb23";

// Safari iOS bỏ qua user-scalable=no trong viewport nên phải chặn pinch-zoom bằng gesture events
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());

const CAPTURE_W = 1200;
const CAPTURE_H = 900;
const DEFAULT_CAPTION = "Giáng Sinh An Lành";

const $ = (id) => document.getElementById(id);

const els = {
  shell: document.querySelector(".pb-shell"),
  fullscreenBtn: $("pb-fullscreen"),
  cameraToggle: $("pb-camera-toggle"),
  video: $("pb-video"),
  preview: $("pb-preview"),
  viewfinder: $("pb-viewfinder"),
  guides: $("pb-guides"),
  previewChip: $("pb-preview-chip"),
  zoomBtn: $("pb-zoom-btn"),
  countdown: $("pb-countdown"),
  flash: $("pb-flash"),
  stateOverlay: $("pb-state"),
  stateIcon: $("pb-state-icon"),
  stateText: $("pb-state-text"),
  stateCamera: $("pb-state-camera"),
  stateUpload: $("pb-state-upload"),
  poseChip: $("pb-pose-chip"),
  cameraSelect: $("pb-camera-select"),
  uploadBtn: $("pb-upload-btn"),
  fileInput: $("pb-file"),
  shootBtn: $("pb-shoot"),
  shootLabel: $("pb-shoot-label"),
  shootSub: $("pb-shoot-sub"),
  cancelBtn: $("pb-cancel"),
  layouts: $("pb-layouts"),
  themes: $("pb-themes"),
  filters: $("pb-filters"),
  shotCount: $("pb-shot-count"),
  caption: $("pb-caption"),
  dateToggle: $("pb-date-toggle"),
  review: $("pb-review"),
  reviewCount: $("pb-review-count"),
  reviewHint: $("pb-review-hint"),
  thumbs: $("pb-thumbs"),
  addShot: $("pb-add-shot"),
  addPhoto: $("pb-add-photo"),
  album: $("pb-album"),
  albumCount: $("pb-album-count"),
  downloadBtn: $("pb-download"),
  shareBtn: $("pb-share"),
  resetBtn: $("pb-reset"),
  toast: $("pb-toast"),
  lightbox: $("pb-lightbox"),
  lightboxStage: $("pb-lightbox-stage"),
  lightboxImg: $("pb-lightbox-img"),
  lightboxTitle: $("pb-lightbox-title"),
  lightboxCount: $("pb-lightbox-count"),
  lightboxNav: $("pb-lightbox-nav"),
  lightboxClose: $("pb-lightbox-close"),
  lightboxPrev: $("pb-lightbox-prev"),
  lightboxNext: $("pb-lightbox-next"),
  lightboxDownload: $("pb-lightbox-download"),
  lightboxReplace: $("pb-lightbox-replace"),
  replacePicker: $("pb-replace-picker"),
  replaceTitle: $("pb-replace-title"),
  replaceGrid: $("pb-replace-grid"),
  replaceClose: $("pb-replace-close"),
};

const state = {
  mode: "live",
  layoutId: "strip",
  themeId: "warm",
  filterId: "original",
  caption: DEFAULT_CAPTION,
  showDate: true,
  shotCount: 4,
  sessionShots: [],
  selectedSlot: 0,
  shots: [],
  stream: null,
  cameras: [],
  cameraId: "",
  mirrored: true,
  counting: false,
  cancelRequested: false,
  cameraOff: false,
  cameraError: "",
  blob: null,
  crop: null,
};

state.shots = new Array(getLayoutById(state.layoutId).shots).fill(null);

/* ---------------- session persistence ---------------- */

const SESSION_DB = "cay-thong-photobooth";
const SESSION_STORE = "session";
const SESSION_KEY = "current";

function openSessionDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("no indexedDB"));
      return;
    }
    const req = indexedDB.open(SESSION_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(SESSION_STORE)) {
        req.result.createObjectStore(SESSION_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readStoredSession() {
  try {
    const db = await openSessionDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(SESSION_STORE, "readonly");
        const req = tx.objectStore(SESSION_STORE).get(SESSION_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

async function writeStoredSession(record) {
  try {
    const db = await openSessionDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(SESSION_STORE, "readwrite");
        tx.objectStore(SESSION_STORE).put(record, SESSION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    /* storage unavailable or full: keep working in memory */
  }
}

async function clearStoredSession() {
  try {
    const db = await openSessionDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(SESSION_STORE, "readwrite");
        tx.objectStore(SESSION_STORE).delete(SESSION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    /* ignore */
  }
}

const photoBlobCache = new WeakMap();

function getPhotoBlob(canvas) {
  let pending = photoBlobCache.get(canvas);
  if (!pending) {
    pending = new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob || null), "image/jpeg", 0.92);
      } catch {
        resolve(null);
      }
    });
    photoBlobCache.set(canvas, pending);
  }
  return pending;
}

async function blobToPhoto(blob) {
  let source = null;
  let objectUrl = "";
  try {
    source = await createImageBitmap(blob);
  } catch {
    objectUrl = URL.createObjectURL(blob);
    try {
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("decode failed"));
        img.src = objectUrl;
      });
    } catch {
      URL.revokeObjectURL(objectUrl);
      throw new Error("decode failed");
    }
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = CAPTURE_W;
    canvas.height = CAPTURE_H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#140d09";
    ctx.fillRect(0, 0, CAPTURE_W, CAPTURE_H);
    ctx.drawImage(source, 0, 0, CAPTURE_W, CAPTURE_H);
    return canvas;
  } finally {
    if (source && typeof source.close === "function") source.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

let saveTimer = 0;
let saveSeq = 0;

function scheduleSave(delay = 150) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = 0;
    persistSession();
  }, delay);
}

function clearPersistedSession() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  saveSeq += 1;
  clearStoredSession();
}

async function persistSession() {
  const seq = ++saveSeq;
  const photos = state.sessionShots.slice();
  if (!photos.length) {
    await clearStoredSession();
    return;
  }
  const record = {
    mode: state.mode === "review" ? "review" : "live",
    layoutId: state.layoutId,
    themeId: state.themeId,
    filterId: state.filterId,
    caption: state.caption,
    showDate: state.showDate,
    shotCount: state.shotCount,
    selectedSlot: state.selectedSlot,
    slots: state.shots.map((photo) => (photo ? photos.indexOf(photo) : -1)),
    photos: null,
  };
  let blobs;
  try {
    blobs = await Promise.all(photos.map(getPhotoBlob));
  } catch {
    return;
  }
  if (seq !== saveSeq || blobs.some((blob) => !blob)) return;
  record.photos = blobs;
  record.savedAt = Date.now();
  await writeStoredSession(record);
}

async function restoreSession() {
  const record = await readStoredSession();
  if (!record || !Array.isArray(record.photos) || !record.photos.length) return false;
  let photos;
  try {
    photos = await Promise.all(record.photos.map(blobToPhoto));
  } catch {
    return false;
  }
  if (!photos.length) return false;
  const layout = getLayoutById(record.layoutId);
  const req = layout.shots;
  state.layoutId = layout.id;
  state.themeId = getThemeById(record.themeId).id;
  state.filterId = getFilterById(record.filterId).id;
  state.caption = typeof record.caption === "string" ? record.caption.slice(0, 28) : DEFAULT_CAPTION;
  state.showDate = record.showDate !== false;
  state.shotCount = clampShotCount(record.shotCount);
  state.sessionShots = photos;
  state.selectedSlot = Math.max(0, Math.min(Number(record.selectedSlot) || 0, req - 1));
  if (record.mode === "review") {
    const slots = new Array(req).fill(null);
    if (Array.isArray(record.slots) && record.slots.length === req) {
      record.slots.forEach((idx, i) => {
        if (Number.isInteger(idx) && idx >= 0 && idx < photos.length) slots[i] = photos[idx];
      });
    }
    state.shots = slots.some(Boolean) ? slots : autoFillSlots(req, photos);
    state.mode = "review";
  } else {
    state.shots = prefixSlots(req, photos);
    state.mode = "live";
  }
  return true;
}

/* ---------------- small helpers ---------------- */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let audioCtx = null;

function getAudio() {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function playTick(strong) {
  const ac = getAudio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = strong ? 880 : 660;
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ac.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.16);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + 0.18);
  } catch {
    /* audio is a nice-to-have */
  }
}

function playMoveSound() {
  const ac = getAudio();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    const body = ac.createOscillator();
    const bodyGain = ac.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(360, t);
    body.frequency.exponentialRampToValueAtTime(190, t + 0.09);
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.13, t + 0.012);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    body.connect(bodyGain).connect(ac.destination);
    body.start(t);
    body.stop(t + 0.17);

    const chime = ac.createOscillator();
    const chimeGain = ac.createGain();
    chime.type = "sine";
    chime.frequency.setValueAtTime(880, t + 0.015);
    chime.frequency.exponentialRampToValueAtTime(1046, t + 0.07);
    chimeGain.gain.setValueAtTime(0.0001, t + 0.015);
    chimeGain.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    chime.connect(chimeGain).connect(ac.destination);
    chime.start(t + 0.015);
    chime.stop(t + 0.26);
  } catch {
    /* audio is a nice-to-have */
  }
}

let shutterBuffer = null;
let shutterPending = null;

// Sample: "camera shutter.wav" by mywhats (freesound.org/s/175517), CC0, warm-filtered.
function loadShutter(ac) {
  if (shutterBuffer || shutterPending || !ac) return shutterPending;
  shutterPending = fetch(new URL("../assets/shutter.wav", import.meta.url))
    .then((res) => {
      if (!res.ok) throw new Error("shutter");
      return res.arrayBuffer();
    })
    .then((data) => ac.decodeAudioData(data))
    .then((buffer) => {
      shutterBuffer = buffer;
      return buffer;
    })
    .catch(() => null)
    .finally(() => {
      shutterPending = null;
    });
  return shutterPending;
}

function playShutter() {
  const ac = getAudio();
  if (!ac) return;
  const play = (buffer) => {
    try {
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const gain = ac.createGain();
      gain.gain.value = 0.23;
      src.connect(gain).connect(ac.destination);
      src.start();
    } catch {
      /* audio is a nice-to-have */
    }
  };
  if (shutterBuffer) {
    play(shutterBuffer);
    return;
  }
  loadShutter(ac).then((buffer) => {
    if (buffer && ac.state !== "closed") play(buffer);
  });
}

let toastTimer = 0;

function toast(message, ms = 3400) {
  els.toast.textContent = message;
  els.toast.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("is-on"), ms);
}

function currentFilter() {
  return getFilterById(state.filterId);
}

function liveFilterCss() {
  const css = currentFilter().css;
  return css === "none" ? "" : css;
}

function isImageFile(file) {
  if (!file) return false;
  if (typeof file.type === "string" && file.type.startsWith("image/")) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name || "");
}

/* ---------------- option controls ---------------- */

function buildLayoutOptions() {
  els.layouts.replaceChildren(
    ...LAYOUTS.map((layout) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pb-layout-card";
      btn.dataset.id = layout.id;
      btn.setAttribute("role", "radio");
      const cells = Array.from({ length: layout.shots }, () => "<i></i>").join("");
      btn.innerHTML = `
        <span class="pb-layout-mini" data-layout="${layout.id}" aria-hidden="true">${cells}</span>
        <span class="pb-option-name">${layout.name}</span>
        <span class="pb-option-desc">${layout.desc}</span>`;
      btn.addEventListener("click", () => setLayout(layout.id));
      return btn;
    })
  );
}

function themeSwatchBackground(theme) {
  const base = `linear-gradient(135deg, ${theme.bg[0]}, ${theme.bg[1]})`;
  switch (theme.pattern) {
    case "gingham":
      return `repeating-linear-gradient(90deg, rgba(255,255,255,.22) 0 4px, transparent 4px 8px), repeating-linear-gradient(0deg, rgba(255,255,255,.22) 0 4px, transparent 4px 8px), ${base}`;
    case "candyStripes":
      return `repeating-linear-gradient(45deg, rgba(255,255,255,.62) 0 4px, transparent 4px 7px, rgba(217,58,69,.2) 7px 10px, transparent 10px 14px), ${base}`;
    case "velvet":
      return `repeating-linear-gradient(90deg, rgba(0,0,0,.28) 0 3px, rgba(255,205,175,.2) 3px 6px, rgba(0,0,0,.12) 6px 9px, rgba(0,0,0,.3) 9px 12px), ${base}`;
    case "floral":
      return `radial-gradient(circle at 30% 35%, #fff6fb 0 3px, transparent 4px), radial-gradient(circle at 70% 65%, #ff9dbb 0 4px, transparent 5px), radial-gradient(circle at 85% 20%, #ffd3e2 0 3px, transparent 4px), radial-gradient(circle at 20% 80%, #ffd86e 0 2px, transparent 3px), ${base}`;
    case "clouds":
      return `radial-gradient(circle at 25% 30%, rgba(255,255,255,.45) 0 7px, transparent 11px), radial-gradient(circle at 75% 70%, rgba(255,156,207,.5) 0 6px, transparent 10px), ${base}`;
    case "film":
      return `radial-gradient(circle, rgba(246,238,220,.9) 0 2px, transparent 2.4px) left 3px top 0 / 7px 8px repeat-y, radial-gradient(circle, rgba(246,238,220,.9) 0 2px, transparent 2.4px) right 3px top 0 / 7px 8px repeat-y, ${base}`;
    default:
      return base;
  }
}

function buildThemeOptions() {
  els.themes.replaceChildren(
    ...THEMES.map((theme) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pb-theme-card";
      btn.dataset.id = theme.id;
      btn.setAttribute("role", "radio");
      const swatch = document.createElement("span");
      swatch.className = "pb-theme-swatch";
      swatch.style.background = themeSwatchBackground(theme);
      for (const color of [theme.accent, theme.accentSoft, theme.ink]) {
        const dot = document.createElement("i");
        dot.style.background = color;
        swatch.appendChild(dot);
      }
      const name = document.createElement("span");
      name.className = "pb-option-name";
      name.textContent = theme.name;
      btn.append(swatch, name);
      btn.addEventListener("click", () => setTheme(theme.id));
      return btn;
    })
  );
}

function buildFilterOptions() {
  els.filters.replaceChildren(
    ...FILTERS.map((filter) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pb-filter-chip";
      btn.dataset.id = filter.id;
      btn.setAttribute("role", "radio");
      btn.textContent = filter.name;
      btn.addEventListener("click", () => setFilter(filter.id));
      return btn;
    })
  );
}

function buildShotCountOptions() {
  els.shotCount.replaceChildren(
    ...SHOT_COUNT_OPTIONS.map((count) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pb-count-chip";
      btn.dataset.count = String(count);
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-label", `${count} kiểu chụp`);
      btn.textContent = String(count);
      btn.addEventListener("click", () => setShotCount(count));
      return btn;
    })
  );
}

function setShotCount(count) {
  if (state.counting) return;
  state.shotCount = clampShotCount(count);
  syncOptionStates();
  syncUI();
  scheduleSave();
}

function syncOptionStates() {
  els.layouts.querySelectorAll(".pb-layout-card").forEach((btn) => {
    const on = btn.dataset.id === state.layoutId;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-checked", String(on));
  });
  els.themes.querySelectorAll(".pb-theme-card").forEach((btn) => {
    const on = btn.dataset.id === state.themeId;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-checked", String(on));
  });
  els.filters.querySelectorAll(".pb-filter-chip").forEach((btn) => {
    const on = btn.dataset.id === state.filterId;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-checked", String(on));
  });
  els.shotCount.querySelectorAll(".pb-count-chip").forEach((btn) => {
    const on = Number(btn.dataset.count) === state.shotCount;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-checked", String(on));
  });
}

function setLayout(id) {
  if (state.counting) return;
  const layout = getLayoutById(id);
  state.layoutId = layout.id;
  state.blob = null;
  els.viewfinder.scrollTop = 0;
  if (state.mode === "review") {
    state.shots = resizeSlots(state.shots, layout.shots, state.sessionShots, { fill: true });
    state.selectedSlot = Math.max(0, Math.min(state.selectedSlot, layout.shots - 1));
  } else {
    state.shots = prefixSlots(layout.shots, state.sessionShots);
  }
  syncOptionStates();
  if (state.mode === "review") {
    renderThumbs();
    updatePreview();
  }
  syncUI();
  scheduleSave();
}

function setTheme(id) {
  state.themeId = getThemeById(id).id;
  state.blob = null;
  syncOptionStates();
  updatePreview();
  scheduleSave();
}

function setFilter(id) {
  state.filterId = getFilterById(id).id;
  state.blob = null;
  els.video.style.filter = liveFilterCss();
  syncOptionStates();
  if (state.mode === "review") renderThumbs();
  updatePreview();
  scheduleSave();
}

/* ---------------- preview & export ---------------- */

let previewRaf = 0;

function schedulePreview() {
  if (state.mode !== "review") return;
  if (previewRaf) return;
  previewRaf = requestAnimationFrame(() => {
    previewRaf = 0;
    updatePreview();
  });
}

function updatePreview() {
  if (state.mode !== "review") return;
  state.blob = null;
  renderPhotobooth(els.preview, {
    layoutId: state.layoutId,
    themeId: state.themeId,
    filterId: state.filterId,
    caption: state.caption,
    showDate: state.showDate,
    dateText: formatShotDate(new Date()),
    shots: state.shots,
  });
}

function exportFilename() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `photobooth-cay-thong-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`;
}

async function ensureBlob() {
  if (state.blob) return state.blob;
  await ensurePhotoboothFonts();
  updatePreview();
  const blob = await new Promise((resolve) => els.preview.toBlob((b) => resolve(b), "image/png"));
  if (!blob) throw new Error("export failed");
  state.blob = blob;
  return blob;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}

async function onDownload() {
  if (state.mode !== "review") return;
  els.downloadBtn.disabled = true;
  try {
    const blob = await ensureBlob();
    downloadBlob(blob, exportFilename());
    toast("Đã tải ảnh PNG về máy.");
  } catch {
    toast("Chưa xuất được ảnh, bạn thử lại nhé.");
  } finally {
    els.downloadBtn.disabled = false;
  }
}

async function onShare() {
  if (state.mode !== "review") return;
  try {
    const blob = await ensureBlob();
    const file = new File([blob], exportFilename(), { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: "Photobooth – Cây Thông Ký Ức",
        text: state.caption.trim() || DEFAULT_CAPTION,
      });
      return;
    }
    downloadBlob(blob, exportFilename());
    toast("Trình duyệt chưa hỗ trợ chia sẻ trực tiếp — ảnh đã được tải về máy.");
  } catch (err) {
    if (err && err.name === "AbortError") return;
    toast("Chưa chia sẻ được, bạn thử tải ảnh về nhé.");
  }
}

function openPreviewLightbox(trigger) {
  if (state.mode !== "review" || state.counting) return;
  if (!els.preview.width || !els.preview.height) return;
  openLightbox([els.preview], 0, trigger === els.preview ? els.zoomBtn : trigger, {
    kind: "preview",
  });
}

/* ---------------- photo lightbox ---------------- */

const VIEWER_MAX_SCALE = 5;
const VIEWER_STEP_SCALE = 2;
const PREVIEW_HIRES_SCALE = 2;

const viewer = {
  open: false,
  photos: [],
  index: 0,
  kind: "photo",
  scale: 1,
  tx: 0,
  ty: 0,
  panMovedAt: 0,
  returnFocus: null,
  replaceSlot: null,
  pickerOpen: false,
};
let viewerPan = null;
let viewerSwipe = null;
let viewerSlideActive = false;
let viewerSlideAnim = null;

function stopViewerSlide() {
  if (viewerSlideAnim) {
    const anim = viewerSlideAnim;
    viewerSlideAnim = null;
    anim.onfinish = null;
    anim.oncancel = null;
    try {
      anim.cancel();
    } catch {
      /* ignore */
    }
  }
  viewerSlideActive = false;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function viewerIsZoomed() {
  return viewer.scale > 1.01;
}

function clampViewerPan() {
  const stage = els.lightboxStage;
  const img = els.lightboxImg;
  const maxTx = Math.max(0, (img.clientWidth * viewer.scale - stage.clientWidth) / 2);
  const maxTy = Math.max(0, (img.clientHeight * viewer.scale - stage.clientHeight) / 2);
  viewer.tx = Math.max(-maxTx, Math.min(maxTx, viewer.tx));
  viewer.ty = Math.max(-maxTy, Math.min(maxTy, viewer.ty));
}

function applyViewerZoom() {
  if (viewer.scale <= 1.001) {
    viewer.scale = 1;
    viewer.tx = 0;
    viewer.ty = 0;
  }
  clampViewerPan();
  const zoomed = viewerIsZoomed();
  els.lightbox.classList.toggle("is-zoomed", zoomed);
  els.lightboxImg.style.opacity = "";
  els.lightboxImg.style.transform = zoomed
    ? `translate3d(${viewer.tx}px, ${viewer.ty}px, 0) scale(${viewer.scale})`
    : "";
  if (!zoomed) els.lightboxImg.style.transition = "";
}

function setViewerZoom(scale, anchor = null) {
  const next = Math.min(VIEWER_MAX_SCALE, Math.max(1, scale));
  if (Math.abs(next - viewer.scale) < 0.001) return;
  const prev = viewer.scale;
  if (anchor) {
    const rect = els.lightboxStage.getBoundingClientRect();
    const cx = anchor.x - (rect.left + rect.width / 2);
    const cy = anchor.y - (rect.top + rect.height / 2);
    const px = (cx - viewer.tx) / prev;
    const py = (cy - viewer.ty) / prev;
    viewer.scale = next;
    viewer.tx = cx - px * next;
    viewer.ty = cy - py * next;
  } else {
    viewer.scale = next;
  }
  applyViewerZoom();
}

function toggleViewerZoom() {
  if (viewerSlideActive) return;
  setViewerZoom(viewerIsZoomed() ? 1 : VIEWER_STEP_SCALE);
}

function onViewerWheel(event) {
  if (!viewer.open || viewerSlideActive) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1;
  const factor = Math.exp(-event.deltaY * unit * 0.0016);
  setViewerZoom(viewer.scale * factor, { x: event.clientX, y: event.clientY });
}

function onViewerPanStart(event) {
  if (!viewer.open || !viewerIsZoomed()) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  viewerPan = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    tx: viewer.tx,
    ty: viewer.ty,
    moved: false,
  };
  try {
    els.lightboxImg.setPointerCapture(event.pointerId);
  } catch {
    /* capture is optional */
  }
  event.preventDefault();
}

function onViewerPanMove(event) {
  if (!viewerPan || event.pointerId !== viewerPan.pointerId) return;
  const dx = event.clientX - viewerPan.startX;
  const dy = event.clientY - viewerPan.startY;
  if (!viewerPan.moved) {
    if (Math.hypot(dx, dy) < 4) return;
    viewerPan.moved = true;
    els.lightbox.classList.add("is-panning");
  }
  event.preventDefault();
  viewer.tx = viewerPan.tx + dx;
  viewer.ty = viewerPan.ty + dy;
  applyViewerZoom();
}

function onViewerPanEnd(event) {
  if (!viewerPan || event.pointerId !== viewerPan.pointerId) return;
  if (viewerPan.moved) viewer.panMovedAt = performance.now();
  viewerPan = null;
  els.lightbox.classList.remove("is-panning");
  try {
    els.lightboxImg.releasePointerCapture(event.pointerId);
  } catch {
    /* capture is optional */
  }
}

function resetViewerZoom() {
  viewerPan = null;
  viewerSwipe = null;
  stopViewerSlide();
  viewer.scale = 1;
  viewer.tx = 0;
  viewer.ty = 0;
  els.lightbox.classList.remove("is-panning", "is-swiping");
  applyViewerZoom();
}

function onViewerSwipeStart(event) {
  if (!viewer.open || viewer.pickerOpen || viewerIsZoomed() || viewerSlideActive) return;
  if (viewer.photos.length < 2 || viewerSwipe) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  viewerSwipe = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startT: performance.now(),
    dx: 0,
    dragging: false,
    cancelled: false,
    captured: false,
  };
}

function onViewerSwipeMove(event) {
  if (!viewerSwipe || event.pointerId !== viewerSwipe.pointerId) return;
  if (viewerIsZoomed()) return;
  const dx = event.clientX - viewerSwipe.startX;
  const dy = event.clientY - viewerSwipe.startY;
  if (!viewerSwipe.dragging) {
    if (viewerSwipe.cancelled) return;
    if (Math.hypot(dx, dy) < 8) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.15) {
      viewerSwipe.cancelled = true;
      return;
    }
    viewerSwipe.dragging = true;
    els.lightbox.classList.add("is-swiping");
    try {
      els.lightboxStage.setPointerCapture(event.pointerId);
      viewerSwipe.captured = true;
    } catch {
      /* capture is optional */
    }
  }
  event.preventDefault();
  viewerSwipe.dx = dx;
  const width = els.lightboxStage.clientWidth || 320;
  const damped =
    Math.abs(dx) > width ? Math.sign(dx) * (width + (Math.abs(dx) - width) * 0.2) : dx;
  els.lightboxImg.style.transition = "none";
  els.lightboxImg.style.transform = `translate3d(${damped}px, 0, 0)`;
  els.lightboxImg.style.opacity = String(Math.max(0.55, 1 - Math.abs(dx) / (width * 1.6)));
}

function onViewerSwipeEnd(event) {
  if (!viewerSwipe || event.pointerId !== viewerSwipe.pointerId) return;
  const swipe = viewerSwipe;
  viewerSwipe = null;
  if (swipe.captured) {
    try {
      els.lightboxStage.releasePointerCapture(event.pointerId);
    } catch {
      /* capture is optional */
    }
  }
  els.lightbox.classList.remove("is-swiping");
  if (!swipe.dragging) return;
  viewer.panMovedAt = performance.now();
  const width = els.lightboxStage.clientWidth || 320;
  const threshold = Math.max(48, Math.min(96, width * 0.16));
  const velocity = Math.abs(swipe.dx) / Math.max(1, performance.now() - swipe.startT);
  const shouldSwitch =
    Math.abs(swipe.dx) >= threshold || (velocity > 0.45 && Math.abs(swipe.dx) >= 24);
  if (shouldSwitch) {
    slideViewer(swipe.dx < 0 ? 1 : -1);
    return;
  }
  const img = els.lightboxImg;
  img.style.transition = "transform 0.18s ease, opacity 0.18s ease";
  img.style.transform = "";
  img.style.opacity = "";
  window.setTimeout(() => {
    if (img.style.transition) img.style.transition = "";
  }, 220);
}

function slideViewer(delta) {
  if (!viewer.open || viewer.photos.length < 2 || viewerSlideActive) return;
  const img = els.lightboxImg;
  if (prefersReducedMotion() || typeof img.animate !== "function") {
    stepViewer(delta, { force: true });
    return;
  }
  viewerSlideActive = true;
  const width = els.lightboxStage.clientWidth || 320;
  const exitX = -delta * width;
  const enterX = delta * width * 0.55;
  const fromTransform = img.style.transform || "translate3d(0px, 0px, 0px)";
  const fromOpacity = img.style.opacity ? Number(img.style.opacity) : 1;
  const out = img.animate(
    [
      { transform: fromTransform, opacity: fromOpacity },
      { transform: `translate3d(${exitX}px, 0px, 0px)`, opacity: 0 },
    ],
    { duration: 170, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }
  );
  viewerSlideAnim = out;
  out.onfinish = () => {
    if (viewerSlideAnim !== out) return;
    out.onfinish = null;
    out.oncancel = null;
    out.cancel();
    viewerSlideAnim = null;
    stepViewer(delta, { force: true });
    if (!viewer.open) {
      viewerSlideActive = false;
      return;
    }
    viewerSlideActive = true;
    img.style.transition = "";
    img.style.opacity = "";
    const enter = img.animate(
      [
        { transform: `translate3d(${enterX}px, 0px, 0px)`, opacity: 0.35 },
        { transform: "translate3d(0px, 0px, 0px)", opacity: 1 },
      ],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
    viewerSlideAnim = enter;
    const done = () => {
      if (viewerSlideAnim !== enter) return;
      viewerSlideAnim = null;
      viewerSlideActive = false;
    };
    enter.onfinish = done;
    enter.oncancel = done;
  };
  out.oncancel = () => {
    if (viewerSlideAnim === out) {
      viewerSlideAnim = null;
      viewerSlideActive = false;
    }
  };
}

let previewHiToken = 0;
let previewHiUrl = "";

function clearPreviewHiRes() {
  previewHiToken += 1;
  if (previewHiUrl) {
    URL.revokeObjectURL(previewHiUrl);
    previewHiUrl = "";
  }
}

function renderPreviewHiRes() {
  const token = previewHiToken;
  const canvas = document.createElement("canvas");
  renderPhotobooth(canvas, {
    layoutId: state.layoutId,
    themeId: state.themeId,
    filterId: state.filterId,
    caption: state.caption,
    showDate: state.showDate,
    dateText: formatShotDate(new Date()),
    shots: state.shots,
    scale: PREVIEW_HIRES_SCALE,
  });
  canvas.toBlob((blob) => {
    if (!blob || token !== previewHiToken || !viewer.open || viewer.kind !== "preview") return;
    if (previewHiUrl) URL.revokeObjectURL(previewHiUrl);
    previewHiUrl = URL.createObjectURL(blob);
    els.lightboxImg.src = previewHiUrl;
  }, "image/jpeg", 0.95);
}

function renderViewer() {
  const shot = viewer.photos[viewer.index];
  if (!shot) return;
  const isPreview = viewer.kind === "preview";
  const replaceSlot = !isPreview && Number.isInteger(viewer.replaceSlot) ? viewer.replaceSlot : null;
  els.lightboxReplace.hidden = replaceSlot === null;
  if (replaceSlot !== null) {
    const slotNo = replaceSlot + 1;
    els.lightboxReplace.title = `Chọn ảnh từ Ảnh đã chụp cho ô khung ${slotNo}`;
    els.lightboxReplace.setAttribute("aria-label", `Đổi ảnh ô khung ${slotNo} từ Ảnh đã chụp`);
  }
  els.lightboxDownload.hidden = !isPreview;
  clearPreviewHiRes();
  els.lightboxImg.src = isPreview
    ? shot.toDataURL("image/jpeg", 0.92)
    : shot.toDataURL("image/png");
  if (isPreview) renderPreviewHiRes();
  els.lightboxTitle.textContent = isPreview ? "Bản xem trước" : "Xem ảnh";
  els.lightboxImg.alt = isPreview
    ? "Bản xem trước photobooth"
    : `Ảnh phóng to ${viewer.index + 1} / ${viewer.photos.length}`;
  const filter = getFilterById(state.filterId);
  els.lightboxImg.style.filter =
    !isPreview && filter && filter.css !== "none" ? filter.css : "none";
  els.lightboxCount.textContent = `${viewer.index + 1} / ${viewer.photos.length}`;
  const multi = viewer.photos.length > 1;
  els.lightboxNav.hidden = !multi;
  resetViewerZoom();
}

function openLightbox(photos, index = 0, trigger = null, options = {}) {
  const list = (photos || []).filter(Boolean);
  if (!list.length) return;
  viewer.photos = list;
  viewer.index = Math.max(0, Math.min(index, list.length - 1));
  viewer.kind = options.kind === "preview" ? "preview" : "photo";
  viewer.replaceSlot = Number.isInteger(options.replaceSlot) ? options.replaceSlot : null;
  viewer.pickerOpen = false;
  els.replacePicker.hidden = true;
  els.replaceGrid.replaceChildren();
  els.lightboxReplace.setAttribute("aria-expanded", "false");
  viewer.open = true;
  const active = document.activeElement;
  viewer.returnFocus =
    trigger instanceof HTMLElement ? trigger : active instanceof HTMLElement ? active : null;
  els.lightbox.hidden = false;
  document.body.classList.add("pb-lightbox-open");
  renderViewer();
  els.lightboxClose.focus({ preventScroll: true });
}

function openShotLightbox(shot, trigger, slot = null) {
  if (!shot) return;
  let photos = state.sessionShots;
  let index = photos.indexOf(shot);
  if (index < 0) {
    photos = [shot];
    index = 0;
  }
  openLightbox(photos, index, trigger, {
    replaceSlot: Number.isInteger(slot) ? slot : null,
  });
}

function closeLightbox() {
  if (!viewer.open) return;
  const target = viewer.returnFocus;
  viewer.open = false;
  viewer.photos = [];
  viewer.index = 0;
  viewer.kind = "photo";
  viewer.replaceSlot = null;
  viewer.pickerOpen = false;
  viewer.returnFocus = null;
  els.replacePicker.hidden = true;
  els.replaceGrid.replaceChildren();
  els.lightboxReplace.setAttribute("aria-expanded", "false");
  clearPreviewHiRes();
  resetViewerZoom();
  els.lightbox.hidden = true;
  els.lightboxImg.removeAttribute("src");
  document.body.classList.remove("pb-lightbox-open");
  if (target && target.isConnected) target.focus({ preventScroll: true });
}

function stepViewer(delta, { force = false } = {}) {
  if (!force && viewerSlideActive) return;
  if (!viewer.open || viewer.photos.length < 2) return;
  viewer.index = (viewer.index + delta + viewer.photos.length) % viewer.photos.length;
  renderViewer();
}

async function onLightboxDownload() {
  if (!viewer.open || viewer.kind !== "preview") return;
  const btn = els.lightboxDownload;
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const blob = await ensureBlob();
    downloadBlob(blob, exportFilename());
    toast("Đã tải ảnh PNG về máy.");
  } catch {
    toast("Chưa xuất được ảnh, bạn thử lại nhé.");
  } finally {
    btn.disabled = false;
  }
}

function renderReplacePicker() {
  const slot = viewer.replaceSlot;
  if (!Number.isInteger(slot)) return;
  const current = state.shots[slot];
  els.replaceTitle.textContent = `Chọn ảnh cho ô khung ${slot + 1}`;
  const nodes = state.sessionShots.map((shot, j) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "pb-pick-item";
    item.dataset.photo = String(j);
    const isCurrent = shot === current;
    if (isCurrent) {
      item.classList.add("is-current");
      item.setAttribute("aria-current", "true");
    }
    item.setAttribute(
      "aria-label",
      `Dùng ảnh ${j + 1} cho ô khung ${slot + 1}${isCurrent ? " (đang dùng)" : ""}`
    );
    const canvas = renderThumbnail(document.createElement("canvas"), shot, state.filterId);
    canvas.className = "pb-pick-img";
    item.appendChild(canvas);
    const num = document.createElement("span");
    num.className = "pb-pick-num";
    num.textContent = String(j + 1);
    item.appendChild(num);
    if (isCurrent) {
      const check = document.createElement("span");
      check.className = "pb-pick-check";
      const icon = document.createElement("i");
      icon.setAttribute("data-lucide", "check");
      icon.setAttribute("aria-hidden", "true");
      check.appendChild(icon);
      item.appendChild(check);
    }
    item.addEventListener("click", () => chooseReplacement(j));
    return item;
  });
  els.replaceGrid.replaceChildren(...nodes);
  refreshIcons();
}

function openReplacePicker() {
  if (!viewer.open || viewer.kind !== "photo" || !Number.isInteger(viewer.replaceSlot)) return;
  if (state.counting) return;
  viewer.pickerOpen = true;
  renderReplacePicker();
  els.replacePicker.hidden = false;
  els.lightboxReplace.setAttribute("aria-expanded", "true");
  const target =
    els.replaceGrid.querySelector(".pb-pick-item.is-current") ||
    els.replaceGrid.querySelector(".pb-pick-item") ||
    els.replaceClose;
  target.focus({ preventScroll: true });
}

function closeReplacePicker({ restoreFocus = true } = {}) {
  if (!viewer.pickerOpen) return;
  viewer.pickerOpen = false;
  els.replacePicker.hidden = true;
  els.replaceGrid.replaceChildren();
  els.lightboxReplace.setAttribute("aria-expanded", "false");
  if (restoreFocus && viewer.open) els.lightboxReplace.focus({ preventScroll: true });
}

function chooseReplacement(photoIndex) {
  const slot = viewer.replaceSlot;
  const photo = state.sessionShots[photoIndex];
  if (!Number.isInteger(slot) || !photo) return;
  closeReplacePicker({ restoreFocus: false });
  applySlotReplacement(slot, photo);
  playMoveSound();
  if (state.mode === "review") {
    renderThumbs();
    updatePreview();
    syncUI();
    scheduleSave();
  } else {
    enterReview();
  }
  toast(`Đã đổi ảnh ô khung ${slot + 1}.`);
  if (viewer.open && viewer.kind === "photo" && viewer.replaceSlot === slot) {
    viewer.photos = state.sessionShots;
    const idx = state.sessionShots.indexOf(photo);
    viewer.index = idx >= 0 ? idx : 0;
    const newPick = els.thumbs.querySelector(`.pb-slot[data-slot="${slot}"] .pb-slot-pick`);
    if (newPick) viewer.returnFocus = newPick;
    renderViewer();
    els.lightboxReplace.focus({ preventScroll: true });
  }
}

function onLightboxReplace() {
  if (!viewer.open || viewer.kind !== "photo" || !Number.isInteger(viewer.replaceSlot)) return;
  if (state.counting || viewerSlideActive) return;
  if (viewer.pickerOpen) closeReplacePicker();
  else openReplacePicker();
}

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenUi() {
  if (!els.fullscreenBtn) return;
  const active = isFullscreenActive();
  els.fullscreenBtn.setAttribute("aria-pressed", String(active));
  els.fullscreenBtn.setAttribute("aria-label", active ? "Thoát toàn màn hình" : "Toàn màn hình");
  els.fullscreenBtn.title = active ? "Thoát toàn màn hình (Esc)" : "Bật toàn màn hình";
  setIcon(els.fullscreenBtn, active ? "minimize" : "maximize", "pb-ic");
}

async function onToggleFullscreen() {
  try {
    if (isFullscreenActive()) {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } else {
      const root = document.documentElement;
      if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      } else {
        toast("Trình duyệt không hỗ trợ chế độ toàn màn hình.");
      }
    }
  } catch {
    toast("Không thể chuyển sang chế độ toàn màn hình.");
  }
}

/* ---------------- thumbnails & capture ---------------- */

let photoDrag = null;
let suppressClicksUntil = 0;

function renderThumbs() {
  const req = getLayoutById(state.layoutId).shots;
  const canCam = Boolean(state.stream);
  const selected = Math.max(0, Math.min(state.selectedSlot, req - 1));
  const nodes = [];
  for (let i = 0; i < req; i += 1) {
    const wrap = document.createElement("div");
    wrap.className = "pb-thumb pb-slot";
    wrap.dataset.slot = String(i);
    wrap.classList.toggle("is-selected", i === selected);

    const shot = state.shots[i];
    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "pb-slot-pick";
    pick.setAttribute("aria-pressed", String(i === selected));
    pick.setAttribute(
      "aria-label",
      `Ô khung ${i + 1}${shot ? " — bấm để xem lớn, kéo để sắp xếp" : " (trống)"}`
    );
    pick.addEventListener("click", () => {
      if (performance.now() < suppressClicksUntil) return;
      selectSlot(i);
      if (!shot) return;
      const trigger = els.thumbs.querySelector(`.pb-slot[data-slot="${i}"] .pb-slot-pick`);
      openShotLightbox(shot, trigger || pick, i);
    });
    if (shot) {
      const canvas = renderThumbnail(document.createElement("canvas"), shot, state.filterId);
      canvas.className = "pb-thumb-img";
      pick.appendChild(canvas);
    } else {
      const empty = document.createElement("div");
      empty.className = "pb-thumb-empty";
      empty.textContent = String(i + 1);
      pick.appendChild(empty);
    }
    wrap.appendChild(pick);
    const idx = document.createElement("span");
    idx.className = "pb-thumb-idx";
    idx.textContent = String(i + 1);
    wrap.appendChild(idx);
    nodes.push(wrap);
  }
  els.thumbs.replaceChildren(...nodes);

  const albumFull = state.sessionShots.length >= MAX_SHOTS;
  els.addShot.disabled = !canCam || state.counting || albumFull;
  els.addShot.title = !canCam
    ? "Cần camera để chụp thêm"
    : albumFull
      ? `Bộ ảnh đã đủ ${MAX_SHOTS} ảnh`
      : "Chụp thêm 1 ảnh vào bộ ảnh";
  els.addShot.setAttribute("aria-label", "Chụp thêm ảnh");
  els.addPhoto.disabled = state.counting || albumFull;
  els.addPhoto.title = albumFull ? `Bộ ảnh đã đủ ${MAX_SHOTS} ảnh` : "Thêm ảnh từ bộ nhớ";
  els.addPhoto.setAttribute("aria-label", "Thêm ảnh từ bộ nhớ");

  const albumNodes = state.sessionShots.map((shot, j) => {
    const item = document.createElement("div");
    item.className = "pb-album-item";
    item.dataset.photo = String(j);
    item.title = "Bấm để xem lớn · Kéo vào ô khung để xếp";
    const slotNo = slotNumberForPhoto(state.shots, shot);
    if (slotNo) item.classList.add("is-used");

    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "pb-album-pick";
    pick.setAttribute("aria-label", `Xem lớn ảnh ${j + 1}`);
    pick.addEventListener("click", () => {
      if (performance.now() < suppressClicksUntil) return;
      openLightbox(state.sessionShots, j, pick);
    });
    const canvas = renderThumbnail(document.createElement("canvas"), shot, state.filterId);
    canvas.className = "pb-thumb-img";
    pick.appendChild(canvas);
    item.appendChild(pick);

    if (slotNo) {
      const badge = document.createElement("span");
      badge.className = "pb-album-badge";
      badge.textContent = String(slotNo);
      item.appendChild(badge);
    }

    return item;
  });
  els.album.replaceChildren(...albumNodes);

  els.reviewCount.textContent = `${state.shots.filter(Boolean).length}/${req} ô`;
  els.albumCount.textContent = `${state.sessionShots.length} ảnh`;
  els.reviewHint.textContent =
    req === 1
      ? "Kéo ảnh từ Ảnh đã chụp vào khung · Bấm ảnh để xem lớn."
      : "Kéo thả để sắp xếp · Bấm ảnh để xem lớn.";
  refreshIcons();
}

function selectSlot(index) {
  if (state.counting) return;
  const req = getLayoutById(state.layoutId).shots;
  state.selectedSlot = Math.max(0, Math.min(index, req - 1));
  renderThumbs();
  scheduleSave();
}

/* ---------------- drag & drop sorting ---------------- */

function applyPhotoDrop(source, slotIndex) {
  const req = getLayoutById(state.layoutId).shots;
  const target = Math.max(0, Math.min(slotIndex, req - 1));
  if (source.type === "slot") {
    if (source.index === target) return;
    state.shots = swapSlots(state.shots, source.index, target);
  } else {
    const photo = state.sessionShots[source.photoIndex];
    if (!photo) return;
    state.shots = placePhoto(state.shots, target, photo).slots;
  }
  state.selectedSlot = target;
  state.blob = null;
  playMoveSound();
  renderThumbs();
  updatePreview();
  scheduleSave();
}

function startPhotoDrag(event, source) {
  if (photoDrag || state.counting || state.mode !== "review") return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const tile = event.target.closest(source.type === "slot" ? ".pb-slot" : ".pb-album-item");
  const canvas = tile?.querySelector("canvas");
  if (!tile || !canvas) return;

  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  const threshold = event.pointerType === "mouse" ? 6 : 10;
  const drag = {
    pointerId,
    source,
    tile,
    canvas,
    active: false,
    ghost: null,
    target: null,
  };
  photoDrag = drag;

  const onMove = (ev) => {
    if (ev.pointerId !== pointerId) return;
    if (!drag.active) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < threshold) return;
      drag.active = true;
      const rect = tile.getBoundingClientRect();
      const ghost = document.createElement("canvas");
      ghost.width = canvas.width || 240;
      ghost.height = canvas.height || 180;
      ghost.getContext("2d").drawImage(canvas, 0, 0, ghost.width, ghost.height);
      ghost.className = "pb-drag-ghost";
      const w = Math.min(rect.width, 128);
      ghost.style.width = `${w}px`;
      ghost.style.height = `${Math.round((w * rect.height) / rect.width)}px`;
      document.body.appendChild(ghost);
      drag.ghost = ghost;
      tile.classList.add("is-dragging");
      document.body.classList.add("pb-dragging");
    }
    ev.preventDefault();
    drag.ghost.style.left = `${ev.clientX}px`;
    drag.ghost.style.top = `${ev.clientY}px`;

    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    const slotEl = under ? under.closest(".pb-slot") : null;
    let target = null;
    if (slotEl) {
      const idx = Number(slotEl.dataset.slot);
      if (Number.isInteger(idx) && (source.type === "album" || idx !== source.index)) {
        target = slotEl;
      }
    }
    if (drag.target !== target) {
      if (drag.target) drag.target.classList.remove("is-drop-target");
      if (target) target.classList.add("is-drop-target");
      drag.target = target;
    }
  };

  const finish = (ev) => {
    if (ev.pointerId !== pointerId) return;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    if (drag.ghost) drag.ghost.remove();
    tile.classList.remove("is-dragging");
    document.body.classList.remove("pb-dragging");
    if (drag.target) drag.target.classList.remove("is-drop-target");
    const dropped = drag.target && ev.type === "pointerup" ? Number(drag.target.dataset.slot) : null;
    const moved = drag.active;
    photoDrag = null;
    if (!moved) return;
    suppressClicksUntil = performance.now() + 350;
    if (dropped !== null && Number.isInteger(dropped)) applyPhotoDrop(source, dropped);
  };

  window.addEventListener("pointermove", onMove, { passive: false });
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}

function drawCover(ctx, src, sourceX, sourceY, sw, sh, dx, dy, dw, dh) {
  if (!sw || !sh) return;
  const srcAspect = sw / sh;
  const dstAspect = dw / dh;
  let cw = sw;
  let ch = sh;
  let sx = 0;
  let sy = 0;
  if (srcAspect > dstAspect) {
    cw = sh * dstAspect;
    sx = (sw - cw) / 2;
  } else {
    ch = sw / dstAspect;
    sy = (sh - ch) / 2;
  }
  ctx.drawImage(src, sourceX + sx, sourceY + sy, cw, ch, dx, dy, dw, dh);
}

const PROBE_W = 160;
const probe = { canvas: null, ctx: null };

function detectVideoRect() {
  const vw = els.video.videoWidth;
  const vh = els.video.videoHeight;
  if (!vw || !vh) return { x: 0, y: 0, w: vw, h: vh };
  if (!probe.canvas) {
    probe.canvas = document.createElement("canvas");
    probe.ctx = probe.canvas.getContext("2d", { willReadFrequently: true });
  }
  const pw = PROBE_W;
  const ph = Math.max(1, Math.round((PROBE_W * vh) / vw));
  if (probe.canvas.width !== pw || probe.canvas.height !== ph) {
    probe.canvas.width = pw;
    probe.canvas.height = ph;
  }
  let rect;
  try {
    probe.ctx.drawImage(els.video, 0, 0, pw, ph);
    rect = detectContentRect(probe.ctx.getImageData(0, 0, pw, ph));
  } catch {
    return { x: 0, y: 0, w: vw, h: vh };
  }
  const kx = vw / pw;
  const ky = vh / ph;
  return {
    x: Math.round(rect.x * kx),
    y: Math.round(rect.y * ky),
    w: Math.max(1, Math.round(rect.w * kx)),
    h: Math.max(1, Math.round(rect.h * ky)),
  };
}

function captureFrame() {
  const canvas = document.createElement("canvas");
  canvas.width = CAPTURE_W;
  canvas.height = CAPTURE_H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#140d09";
  ctx.fillRect(0, 0, CAPTURE_W, CAPTURE_H);
  if (state.mirrored) {
    ctx.translate(CAPTURE_W, 0);
    ctx.scale(-1, 1);
  }
  const rect = detectVideoRect();
  drawCover(ctx, els.video, rect.x, rect.y, rect.w, rect.h, 0, 0, CAPTURE_W, CAPTURE_H);
  return canvas;
}

function showCountdown(text) {
  els.countdown.textContent = text;
  els.countdown.classList.remove("is-on");
  void els.countdown.offsetWidth;
  els.countdown.classList.add("is-on");
}

function hideCountdown() {
  els.countdown.classList.remove("is-on");
  els.countdown.textContent = "";
}

function triggerFlash() {
  els.flash.classList.remove("is-on");
  void els.flash.offsetWidth;
  els.flash.classList.add("is-on");
}

async function runCaptureSequence({ count, append = false } = {}) {
  if (state.counting) return;
  if (!state.stream || !els.video.videoWidth) {
    toast(
      append
        ? "Camera chưa sẵn sàng để chụp thêm."
        : "Camera chưa sẵn sàng — hãy thử lại hoặc tải ảnh lên nhé."
    );
    return;
  }
  const total = append ? 1 : Math.max(1, count || state.shotCount);
  state.counting = true;
  state.cancelRequested = false;
  els.video.style.filter = liveFilterCss();
  syncUI();

  const captured = [];
  let cancelled = false;
  for (let k = 0; k < total; k += 1) {
    if (state.cancelRequested) {
      cancelled = true;
      break;
    }
    els.poseChip.hidden = false;
    els.poseChip.textContent =
      total > 1 ? `Ảnh ${k + 1}/${total}` : append ? "Chuẩn bị chụp thêm" : "Chuẩn bị tạo dáng";
    for (const n of [3, 2, 1]) {
      if (state.cancelRequested) {
        cancelled = true;
        break;
      }
      showCountdown(String(n));
      playTick(n === 1);
      await wait(760);
    }
    hideCountdown();
    if (cancelled || state.cancelRequested) {
      cancelled = true;
      break;
    }
    triggerFlash();
    playShutter();
    captured.push(captureFrame());
    state.blob = null;
    if (k < total - 1) {
      els.poseChip.textContent = "Đổi dáng nào!";
      await wait(900);
    }
  }

  hideCountdown();
  els.poseChip.hidden = true;
  state.counting = false;

  if (cancelled) {
    toast("Đã huỷ chụp.");
    if (append && state.mode === "review" && state.sessionShots.length) {
      enterReview();
    } else {
      state.sessionShots = [];
      state.shots = new Array(getLayoutById(state.layoutId).shots).fill(null);
      state.selectedSlot = 0;
      clearPersistedSession();
      goLive();
    }
    return;
  }

  if (append) {
    const photo = captured[0];
    state.sessionShots = state.sessionShots.concat(photo);
    const emptyIdx = state.shots.findIndex((entry) => !entry);
    if (emptyIdx >= 0) {
      state.shots = state.shots.slice();
      state.shots[emptyIdx] = photo;
      state.selectedSlot = emptyIdx;
    }
    state.blob = null;
    renderThumbs();
    updatePreview();
    syncUI();
    scheduleSave();
    toast(
      emptyIdx >= 0
        ? `Đã chụp thêm ảnh vào ô khung ${emptyIdx + 1}.`
        : "Đã chụp thêm 1 ảnh vào bộ ảnh — kéo vào ô khung để thay thế."
    );
    return;
  }

  state.sessionShots = captured;
  state.shots = autoFillSlots(getLayoutById(state.layoutId).shots, captured);
  state.selectedSlot = 0;
  state.blob = null;
  enterReview();
}

async function onAddShot() {
  if (state.counting || state.mode !== "review") return;
  if (state.sessionShots.length >= MAX_SHOTS) {
    toast(`Bộ ảnh đã đủ ${MAX_SHOTS} ảnh.`);
    return;
  }
  if (!state.stream || !els.video.videoWidth) {
    toast(
      state.cameraOff
        ? "Camera đang tắt — hãy bật camera để chụp thêm."
        : "Camera chưa sẵn sàng để chụp thêm."
    );
    return;
  }
  await runCaptureSequence({ count: 1, append: true });
}

/* ---------------- uploads ---------------- */

function loadViaImg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode failed"));
    };
    img.src = url;
  });
}

async function loadImageToCanvas(file) {
  let src;
  try {
    src = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    try {
      src = await createImageBitmap(file);
    } catch {
      src = await loadViaImg(file);
    }
  }
  const canvas = document.createElement("canvas");
  canvas.width = CAPTURE_W;
  canvas.height = CAPTURE_H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#140d09";
  ctx.fillRect(0, 0, CAPTURE_W, CAPTURE_H);
  const sw = src.width || src.naturalWidth || 0;
  const sh = src.height || src.naturalHeight || 0;
  drawCover(ctx, src, 0, 0, sw, sh, 0, 0, CAPTURE_W, CAPTURE_H);
  if (src && typeof src.close === "function") src.close();
  return canvas;
}

async function handleUploads(fileList) {
  if (state.counting) return;
  const inReview = state.mode === "review";
  const room = Math.max(0, MAX_SHOTS - state.sessionShots.length);
  if (inReview && room === 0) {
    toast(`Bộ ảnh đã đủ ${MAX_SHOTS} ảnh — kéo ảnh vào ô khung để thay thế.`);
    return;
  }
  const limit = inReview ? room : Math.max(0, state.shotCount - state.sessionShots.length);
  const files = fileList.filter(isImageFile).slice(0, limit);
  if (!files.length) {
    toast("Hãy chọn tệp ảnh (JPG, PNG, WEBP…).");
    return;
  }
  const loaded = [];
  for (const file of files) {
    try {
      loaded.push(await loadImageToCanvas(file));
    } catch {
      /* skip unreadable file */
    }
  }
  if (!loaded.length) {
    toast("Không đọc được ảnh nào. Hãy thử JPG hoặc PNG khác nhé.");
    return;
  }
  state.blob = null;
  state.sessionShots = state.sessionShots.concat(loaded);
  if (inReview) {
    const slots = state.shots.slice();
    let empty = slots.findIndex((entry) => !entry);
    for (const photo of loaded) {
      if (empty < 0) break;
      slots[empty] = photo;
      state.selectedSlot = empty;
      empty = slots.findIndex((entry, i) => i > empty && !entry);
    }
    state.shots = slots;
    renderThumbs();
    updatePreview();
    scheduleSave();
    toast(`Đã thêm ${loaded.length} ảnh vào bộ ảnh.`);
    return;
  }
  const req = getLayoutById(state.layoutId).shots;
  state.shots = prefixSlots(req, state.sessionShots);
  if (state.sessionShots.length >= state.shotCount) {
    enterReview();
    return;
  }
  syncUI();
  scheduleSave();
  toast(`Đã thêm ${loaded.length} ảnh — còn ${state.shotCount - state.sessionShots.length} ảnh nữa để hoàn tất lượt chụp.`);
}

function applySlotReplacement(slot, photo) {
  const nextShots = state.shots.slice();
  nextShots[slot] = photo;
  state.shots = nextShots;
  state.selectedSlot = slot;
  state.blob = null;
}

async function onFilesPicked() {
  const files = Array.from(els.fileInput.files || []);
  els.fileInput.value = "";
  if (!files.length) return;
  await handleUploads(files);
}

/* ---------------- modes ---------------- */

function enterReview() {
  const req = getLayoutById(state.layoutId).shots;
  if (!state.sessionShots.length) {
    goLive();
    return;
  }
  if (state.shots.some(Boolean)) {
    state.shots = resizeSlots(state.shots, req, state.sessionShots, { fill: true });
  } else {
    state.shots = autoFillSlots(req, state.sessionShots);
  }
  state.selectedSlot = Math.max(0, Math.min(state.selectedSlot, req - 1));
  state.mode = "review";
  els.viewfinder.scrollTop = 0;
  els.review.hidden = false;
  renderThumbs();
  updatePreview();
  syncUI();
  scheduleSave();
  if (window.matchMedia("(max-width: 920px)").matches) {
    els.viewfinder.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function goLive() {
  state.mode = "live";
  state.blob = null;
  syncUI();
}

function resetAll() {
  if (state.counting) return;
  state.sessionShots = [];
  state.shots = new Array(getLayoutById(state.layoutId).shots).fill(null);
  state.selectedSlot = 0;
  state.blob = null;
  clearPersistedSession();
  goLive();
  toast("Đã xoá ảnh, sẵn sàng cho lượt mới.");
}

let stateIconName = "camera";

function syncStateIcon(name) {
  if (!els.stateIcon || stateIconName === name) return;
  stateIconName = name;
  setIcon(els.stateIcon, name, "");
}

function syncCameraToggleUi() {
  if (!els.cameraToggle) return;
  const on = !state.cameraOff && !state.cameraError;
  const label = on ? "Tắt camera" : "Bật camera";
  els.cameraToggle.setAttribute("aria-pressed", String(on));
  els.cameraToggle.setAttribute("aria-label", label);
  els.cameraToggle.title = label;
  els.cameraToggle.disabled = state.counting;
  els.cameraToggle.hidden = state.mode === "review" && on;
  const icon = on ? "video-off" : "video";
  if (els.cameraToggle.dataset.iconName !== icon) {
    els.cameraToggle.dataset.iconName = icon;
    setIcon(els.cameraToggle, icon, "pb-ic");
  }
}

function syncUI() {
  const layout = getLayoutById(state.layoutId);
  const req = layout.shots;
  const filled = state.shots.filter(Boolean).length;
  const uploaded = state.sessionShots.length;
  const hasStream = Boolean(state.stream);

  let vf;
  if (state.counting) vf = "live";
  else if (state.mode === "review") vf = "preview";
  else if (hasStream) vf = "live";
  else if (state.cameraOff) vf = "off";
  else if (state.cameraError) vf = "error";
  else vf = "loading";

  els.viewfinder.dataset.mode = vf;
  els.viewfinder.dataset.layout = state.layoutId;
  els.guides.hidden = vf !== "live";
  els.previewChip.hidden = vf !== "preview";
  els.zoomBtn.hidden = vf !== "preview";
  els.stateOverlay.hidden = !(vf === "loading" || vf === "error" || vf === "off");
  els.stateCamera.hidden = vf !== "off";
  els.stateUpload.hidden = vf !== "error" && vf !== "off";
  syncStateIcon(vf === "off" ? "video-off" : "camera");
  if (vf === "loading") els.stateText.textContent = "Đang mở camera…";
  if (vf === "off") {
    els.stateText.textContent =
      uploaded > 0
        ? `Camera đã tắt. Đã có ${uploaded}/${state.shotCount} ảnh — bật camera hoặc tải thêm ảnh để hoàn tất.`
        : "Camera đã tắt. Bật lại để chụp hoặc chọn ảnh từ máy.";
  }
  if (vf === "error") {
    els.stateText.textContent =
      uploaded > 0
        ? `Đã có ${uploaded}/${state.shotCount} ảnh. Camera chưa dùng được — hãy tải thêm ảnh để hoàn tất lượt chụp.`
        : state.cameraError;
  }

  els.cameraSelect.hidden = !hasStream || !shouldShowCameraPicker(state.cameras);
  els.shell.classList.toggle("is-counting", state.counting);
  els.shell.classList.toggle("is-review", state.mode === "review");
  els.shell.classList.toggle("is-error", vf === "error");
  els.shell.classList.toggle("is-camera-off", vf === "off");
  els.resetBtn.disabled =
    state.counting || (state.mode === "live" && uploaded === 0 && filled === 0);
  els.review.hidden = state.mode !== "review";
  els.cancelBtn.hidden = !state.counting;
  if (!state.counting) els.poseChip.hidden = true;
  if (!state.stream) els.video.style.filter = "";

  const shootDisabled = state.counting || !hasStream;
  els.shootBtn.disabled = shootDisabled;
  if (state.counting) {
    els.shootLabel.textContent = "Đang chụp…";
    els.shootSub.textContent = "Bấm Huỷ để dừng lại";
  } else if (state.mode === "review") {
    if (!hasStream) {
      els.shootLabel.textContent = state.cameraOff ? "Camera đang tắt" : "Chưa có camera";
      els.shootSub.textContent = "Bật camera ở góc trên để chụp lại";
    } else {
      els.shootLabel.textContent = "Chụp lại tất cả";
      els.shootSub.textContent = "Xoá lượt chụp hiện tại và quay lại camera";
    }
  } else if (!hasStream) {
    if (state.cameraOff) {
      els.shootLabel.textContent = "Camera đang tắt";
      els.shootSub.textContent = "Bật camera ở góc trên hoặc tải ảnh lên";
    } else {
      els.shootLabel.textContent = state.cameraError ? "Chưa có camera" : "Đang mở camera…";
      els.shootSub.textContent = state.cameraError ? "Tải ảnh lên để tạo photostrip" : "Vui lòng đợi trong giây lát";
    }
  } else {
    els.shootLabel.textContent = `Chụp ${state.shotCount} ảnh`;
    els.shootSub.textContent = "Đếm ngược 3 · 2 · 1 rồi chụp liên tiếp";
  }
  syncCameraToggleUi();

  const uploadLabel = els.uploadBtn.querySelector("span");
  if (uploadLabel) uploadLabel.textContent = state.mode === "review" ? "Thêm ảnh" : "Tải ảnh lên";
}

/* ---------------- camera ---------------- */

let cropTimer = null;

function applyLiveCrop() {
  if (!state.crop || !state.stream) {
    els.video.style.transform = "";
    return;
  }
  const vw = els.video.videoWidth;
  const vh = els.video.videoHeight;
  const W = els.viewfinder.clientWidth;
  const H = els.viewfinder.clientHeight;
  if (!vw || !vh || !W || !H) return;
  const { x, y, w, h } = state.crop;
  const av = vw / vh;
  const renderedW = Math.max(W, H * av);
  const renderedH = Math.max(H, W / av);
  const left = (W - renderedW) / 2;
  const top = (H - renderedH) / 2;
  const aw = w * renderedW;
  const ah = h * renderedH;
  const s = Math.max(W / aw, H / ah);
  let dx = s * (W / 2 - (left + (x + w / 2) * renderedW));
  const dy = s * (H / 2 - (top + (y + h / 2) * renderedH));
  if (state.mirrored) dx = -dx;
  els.video.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${s.toFixed(4)})${state.mirrored ? " scaleX(-1)" : ""}`;
}

function syncVideoCrop() {
  const vw = els.video.videoWidth;
  const vh = els.video.videoHeight;
  if (!state.stream || !vw || !vh || els.video.readyState < 2) return;
  const rect = detectVideoRect();
  const full = rect.x <= 1 && rect.y <= 1 && rect.w >= vw - 2 && rect.h >= vh - 2;
  const next = full ? null : { x: rect.x / vw, y: rect.y / vh, w: rect.w / vw, h: rect.h / vh };
  const prev = state.crop;
  const changed =
    (!next) !== (!prev) ||
    (next &&
      prev &&
      (Math.abs(next.x - prev.x) > 0.02 ||
        Math.abs(next.y - prev.y) > 0.02 ||
        Math.abs(next.w - prev.w) > 0.02 ||
        Math.abs(next.h - prev.h) > 0.02));
  if (changed) {
    state.crop = next;
    applyLiveCrop();
  }
}

function stopCropWatch() {
  if (cropTimer) clearInterval(cropTimer);
  cropTimer = null;
}

function startCropWatch() {
  stopCropWatch();
  syncVideoCrop();
  cropTimer = setInterval(syncVideoCrop, 800);
}

function buildCameraConstraints(deviceId) {
  const base = { width: { ideal: 1280 }, height: { ideal: 960 }, aspectRatio: { ideal: 4 / 3 } };
  return deviceId ? { ...base, deviceId: { exact: deviceId } } : { ...base, facingMode: { ideal: "user" } };
}

let cameraAttempt = 0;

function stopStream() {
  stopCropWatch();
  state.crop = null;
  els.video.style.transform = "";
  const stream = state.stream;
  state.stream = null;
  els.video.srcObject = null;
  if (stream) {
    try {
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      /* ignore */
    }
  }
}

async function refreshCameras() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  let devices = [];
  try {
    devices = await navigator.mediaDevices.enumerateDevices();
  } catch {
    return;
  }
  const cams = normalizeVideoInputs(devices);
  state.cameras = cams;
  if (!shouldShowCameraPicker(cams)) {
    els.cameraSelect.hidden = true;
    return;
  }
  els.cameraSelect.replaceChildren(...cams.map((cam) => new Option(cam.label, cam.deviceId)));
  const active = cams.some((cam) => cam.deviceId === state.cameraId)
    ? state.cameraId
    : resolveCameraSelection(cams, "", "");
  els.cameraSelect.value = active;
  els.cameraSelect.hidden = false;
}

function toggleCamera() {
  if (state.counting) return;
  if (state.cameraOff || state.cameraError) {
    initCamera(state.cameraId || "");
  } else {
    turnCameraOff();
  }
}

function turnCameraOff() {
  cameraAttempt += 1;
  stopStream();
  state.cameraOff = true;
  state.cameraError = "";
  syncUI();
  if (state.mode === "review") renderThumbs();
  toast("Đã tắt camera.");
}

async function initCamera(preferredId = "") {
  const attempt = ++cameraAttempt;
  state.cameraOff = false;
  state.cameraError = "";
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    state.cameraError = "Trình duyệt không hỗ trợ camera. Bạn vẫn có thể tải ảnh lên để tạo photostrip.";
    state.stream = null;
    syncUI();
    if (state.mode === "review") renderThumbs();
    return;
  }
  stopStream();
  syncUI();

  let stream = null;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: buildCameraConstraints(preferredId) });
    } catch (err) {
      if (attempt !== cameraAttempt) return;
      if (preferredId || (err && err.name === "OverconstrainedError")) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } else {
        throw err;
      }
    }
  } catch (err) {
    if (attempt !== cameraAttempt) return;
    const denied = err && ["NotAllowedError", "SecurityError", "PermissionDeniedError"].includes(err.name);
    state.cameraError = denied
      ? "Bạn chưa cho phép dùng camera. Hãy cấp quyền camera cho trang này, hoặc tải ảnh lên để tạo photostrip."
      : "Không mở được camera trên thiết bị này. Bạn vẫn có thể tải ảnh lên để tạo photostrip.";
    state.stream = null;
    syncUI();
    if (state.mode === "review") renderThumbs();
    return;
  }
  if (attempt !== cameraAttempt) {
    try {
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      /* ignore */
    }
    return;
  }

  state.stream = stream;
  els.video.srcObject = stream;
  try {
    await els.video.play();
  } catch {
    /* autoplay muted is allowed; ignore */
  }
  if (attempt !== cameraAttempt) {
    try {
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      /* ignore */
    }
    return;
  }
  const track = stream.getVideoTracks()[0];
  const settings = (track && track.getSettings && track.getSettings()) || {};
  const label = (track && track.label) || "";
  state.cameraId = settings.deviceId || preferredId || "";
  state.mirrored = settings.facingMode
    ? settings.facingMode !== "environment"
    : !/(back|rear|sau|environment)/i.test(label);
  els.viewfinder.classList.toggle("is-mirrored", state.mirrored);
  startCropWatch();
  if (track) {
    track.addEventListener("ended", () => {
      if (state.stream !== stream) return;
      stopCropWatch();
      state.crop = null;
      els.video.style.transform = "";
      state.stream = null;
      state.cameraError = "Camera đã ngắt kết nối. Hãy kết nối lại hoặc tải ảnh lên.";
      syncUI();
      if (state.mode === "review") renderThumbs();
    });
  }
  await refreshCameras();
  if (attempt !== cameraAttempt) {
    els.cameraSelect.hidden = !state.stream || !shouldShowCameraPicker(state.cameras);
    return;
  }
  syncUI();
  if (state.mode === "review") renderThumbs();
}

/* ---------------- init ---------------- */

function onShoot() {
  loadShutter(getAudio());
  if (state.counting) return;
  if (state.mode === "review") {
    resetAll();
    return;
  }
  if (!state.stream) {
    toast(
      state.cameraOff
        ? "Camera đang tắt — hãy bật camera ở góc trên hoặc tải ảnh lên nhé."
        : "Chưa có camera — hãy tải ảnh lên để tạo photostrip."
    );
    return;
  }
  runCaptureSequence({ count: state.shotCount });
}

function openFilePicker() {
  if (state.counting) return;
  els.fileInput.value = "";
  els.fileInput.click();
}

function init() {
  buildLayoutOptions();
  buildThemeOptions();
  buildFilterOptions();
  buildShotCountOptions();
  syncOptionStates();
  els.caption.value = state.caption;

  els.caption.addEventListener("input", () => {
    state.caption = els.caption.value;
    schedulePreview();
    scheduleSave();
  });
  els.dateToggle.addEventListener("change", () => {
    state.showDate = els.dateToggle.checked;
    updatePreview();
    scheduleSave();
  });
  els.cameraSelect.addEventListener("change", () => initCamera(els.cameraSelect.value));
  if (els.cameraToggle) els.cameraToggle.addEventListener("click", toggleCamera);
  if (els.stateCamera) els.stateCamera.addEventListener("click", () => initCamera(state.cameraId || ""));
  els.uploadBtn.addEventListener("click", openFilePicker);
  els.stateUpload.addEventListener("click", openFilePicker);
  els.fileInput.addEventListener("change", onFilesPicked);
  els.shootBtn.addEventListener("click", onShoot);
  els.cancelBtn.addEventListener("click", () => {
    if (state.counting) state.cancelRequested = true;
  });
  els.resetBtn.addEventListener("click", resetAll);
  els.downloadBtn.addEventListener("click", onDownload);
  els.shareBtn.addEventListener("click", onShare);
  els.addShot.addEventListener("click", onAddShot);
  els.addPhoto.addEventListener("click", openFilePicker);
  els.thumbs.addEventListener("pointerdown", (event) => {
    const pick = event.target.closest(".pb-slot-pick");
    if (!pick) return;
    const slotEl = pick.closest(".pb-slot");
    const index = Number(slotEl?.dataset.slot);
    if (!Number.isInteger(index) || !state.shots[index]) return;
    startPhotoDrag(event, { type: "slot", index });
  });
  els.album.addEventListener("pointerdown", (event) => {
    const pick = event.target.closest(".pb-album-pick");
    if (!pick) return;
    const item = pick.closest(".pb-album-item");
    const photoIndex = Number(item?.dataset.photo);
    if (!Number.isInteger(photoIndex)) return;
    startPhotoDrag(event, { type: "album", photoIndex });
  });
  els.zoomBtn.addEventListener("click", () => openPreviewLightbox(els.zoomBtn));
  els.preview.addEventListener("click", () => openPreviewLightbox(els.preview));
  els.lightboxClose.addEventListener("click", closeLightbox);
  els.lightboxPrev.addEventListener("click", () => stepViewer(-1));
  els.lightboxNext.addEventListener("click", () => stepViewer(1));
  els.lightboxDownload.addEventListener("click", onLightboxDownload);
  els.lightboxReplace.addEventListener("click", onLightboxReplace);
  els.replaceClose.addEventListener("click", () => closeReplacePicker());
  els.replacePicker.addEventListener("click", (event) => {
    if (event.target === els.replacePicker) closeReplacePicker();
  });
  els.lightboxImg.addEventListener("click", () => {
    if (viewerSlideActive) return;
    if (performance.now() < viewer.panMovedAt + 250) return;
    toggleViewerZoom();
  });
  els.lightboxStage.addEventListener("wheel", onViewerWheel, { passive: false });
  els.lightboxImg.addEventListener("pointerdown", onViewerPanStart);
  els.lightboxImg.addEventListener("pointermove", onViewerPanMove);
  els.lightboxImg.addEventListener("pointerup", onViewerPanEnd);
  els.lightboxImg.addEventListener("pointercancel", onViewerPanEnd);
  els.lightboxStage.addEventListener("pointerdown", onViewerSwipeStart);
  els.lightboxStage.addEventListener("pointermove", onViewerSwipeMove);
  els.lightboxStage.addEventListener("pointerup", onViewerSwipeEnd);
  els.lightboxStage.addEventListener("pointercancel", onViewerSwipeEnd);
  els.lightboxStage.addEventListener("click", (event) => {
    if (viewerSlideActive) return;
    if (performance.now() < viewer.panMovedAt + 250) return;
    if (event.target === els.lightboxStage && !viewerIsZoomed()) closeLightbox();
  });
  if (els.fullscreenBtn) {
    els.fullscreenBtn.addEventListener("click", onToggleFullscreen);
    document.addEventListener("fullscreenchange", syncFullscreenUi);
    document.addEventListener("webkitfullscreenchange", syncFullscreenUi);
    syncFullscreenUi();
  }
  document.addEventListener("keydown", (event) => {
    if (viewer.open) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (viewer.pickerOpen) closeReplacePicker();
        else closeLightbox();
        return;
      }
      if (viewer.pickerOpen) {
        if (event.key === "Tab") {
          const focusables = Array.from(
            els.replacePicker.querySelectorAll("button:not([hidden]):not(:disabled)")
          );
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepViewer(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stepViewer(1);
        return;
      }
      if (event.key === "Tab") {
        const focusables = Array.from(
          els.lightbox.querySelectorAll("button:not([hidden]):not(:disabled)")
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (event.key === "Escape" && state.counting) state.cancelRequested = true;
  });
  window.addEventListener("resize", () => {
    applyLiveCrop();
    if (viewer.open) applyViewerZoom();
  });
  window.addEventListener("pointerdown", () => loadShutter(getAudio()), { once: true, passive: true });
  window.addEventListener("pagehide", () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = 0;
      persistSession();
    }
  });

  refreshIcons();
  syncUI();
  ensurePhotoboothFonts();
  boot();
}

async function boot() {
  const restored = await restoreSession();
  if (restored) {
    els.caption.value = state.caption;
    els.dateToggle.checked = state.showDate;
    els.video.style.filter = liveFilterCss();
    syncOptionStates();
    if (state.mode === "review") {
      els.review.hidden = false;
      renderThumbs();
      updatePreview();
    }
    syncUI();
  }
  initCamera();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
