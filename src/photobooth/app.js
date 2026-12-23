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
} from "./presets.js";
import { renderPhotobooth, renderThumbnail, ensurePhotoboothFonts } from "./render.js";
import { detectContentRect } from "./crop.js";
import {
  SHOT_COUNT_OPTIONS,
  MAX_SHOTS,
  clampShotCount,
  prefixSlots,
  autoFillSlots,
  resizeSlots,
  placePhoto,
  slotNumberForPhoto,
} from "./slots.js";

const CAPTURE_W = 1200;
const CAPTURE_H = 900;
const DEFAULT_CAPTION = "Giáng Sinh An Lành";

const $ = (id) => document.getElementById(id);

const els = {
  shell: document.querySelector(".pb-shell"),
  fullscreenBtn: $("pb-fullscreen"),
  video: $("pb-video"),
  preview: $("pb-preview"),
  viewfinder: $("pb-viewfinder"),
  guides: $("pb-guides"),
  previewChip: $("pb-preview-chip"),
  zoomBtn: $("pb-zoom-btn"),
  countdown: $("pb-countdown"),
  flash: $("pb-flash"),
  stateOverlay: $("pb-state"),
  stateText: $("pb-state-text"),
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
  album: $("pb-album"),
  albumCount: $("pb-album-count"),
  downloadBtn: $("pb-download"),
  shareBtn: $("pb-share"),
  exportMeta: $("pb-export-meta"),
  resetBtn: $("pb-reset"),
  toast: $("pb-toast"),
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
  cameraError: "",
  blob: null,
  pendingReplaceSlot: null,
  zoomed: false,
  crop: null,
};

state.shots = new Array(getLayoutById(state.layoutId).shots).fill(null);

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

function playShutter() {
  const ac = getAudio();
  if (!ac) return;
  try {
    const len = Math.floor(ac.sampleRate * 0.09);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const gain = ac.createGain();
    gain.gain.value = 0.2;
    src.connect(gain).connect(ac.destination);
    src.start();
  } catch {
    /* audio is a nice-to-have */
  }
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
      btn.innerHTML = `
        <span class="pb-layout-mini" data-layout="${layout.id}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="pb-option-name">${layout.name}</span>
        <span class="pb-option-desc">${layout.desc}</span>`;
      btn.addEventListener("click", () => setLayout(layout.id));
      return btn;
    })
  );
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
      swatch.style.background = `linear-gradient(135deg, ${theme.bg[0]}, ${theme.bg[1]})`;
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
  state.zoomed = false;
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
}

function setTheme(id) {
  state.themeId = getThemeById(id).id;
  state.blob = null;
  syncOptionStates();
  updatePreview();
}

function setFilter(id) {
  state.filterId = getFilterById(id).id;
  state.blob = null;
  els.video.style.filter = liveFilterCss();
  syncOptionStates();
  if (state.mode === "review") renderThumbs();
  updatePreview();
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
  const layout = getLayoutById(state.layoutId);
  renderPhotobooth(els.preview, {
    layoutId: state.layoutId,
    themeId: state.themeId,
    filterId: state.filterId,
    caption: state.caption,
    showDate: state.showDate,
    dateText: formatShotDate(new Date()),
    shots: state.shots,
  });
  els.exportMeta.textContent = `${layout.name} · PNG ${layout.width} × ${layout.height}px · xử lý riêng trên thiết bị của bạn`;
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

function toggleZoom() {
  if (state.mode !== "review") return;
  state.zoomed = !state.zoomed;
  els.viewfinder.classList.toggle("is-zoomed", state.zoomed);
  const label = els.zoomBtn.querySelector("span");
  if (label) label.textContent = state.zoomed ? "Thu gọn" : "Phóng to";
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

function renderThumbs() {
  const req = getLayoutById(state.layoutId).shots;
  const canCam = Boolean(state.stream);
  const selected = Math.max(0, Math.min(state.selectedSlot, req - 1));
  const nodes = [];
  for (let i = 0; i < req; i += 1) {
    const wrap = document.createElement("div");
    wrap.className = "pb-thumb pb-slot";
    wrap.classList.toggle("is-selected", i === selected);

    const shot = state.shots[i];
    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "pb-slot-pick";
    pick.setAttribute("aria-pressed", String(i === selected));
    pick.setAttribute("aria-label", `Ô khung ${i + 1}${shot ? "" : " (trống)"}`);
    pick.addEventListener("click", () => selectSlot(i));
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

    const actions = document.createElement("div");
    actions.className = "pb-thumb-actions";
    const retake = document.createElement("button");
    retake.type = "button";
    retake.className = "pb-thumb-btn";
    retake.disabled = !canCam || state.counting;
    retake.setAttribute("aria-label", `Chụp lại ảnh ô ${i + 1}`);
    retake.title = canCam ? "Chụp lại ảnh này" : "Cần camera để chụp lại";
    retake.innerHTML = '<i data-lucide="camera" aria-hidden="true"></i>';
    retake.addEventListener("click", () => retakeSlot(i));

    const replace = document.createElement("button");
    replace.type = "button";
    replace.className = "pb-thumb-btn";
    replace.disabled = state.counting;
    replace.setAttribute("aria-label", `Đổi ảnh ô ${i + 1} từ máy`);
    replace.title = "Chọn ảnh khác từ máy";
    replace.innerHTML = '<i data-lucide="image-up" aria-hidden="true"></i>';
    replace.addEventListener("click", () => {
      state.pendingReplaceSlot = i;
      els.fileInput.value = "";
      els.fileInput.click();
    });

    actions.append(retake, replace);
    wrap.appendChild(actions);
    nodes.push(wrap);
  }
  els.thumbs.replaceChildren(...nodes);

  const albumNodes = state.sessionShots.map((shot, j) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pb-album-item";
    const slotNo = slotNumberForPhoto(state.shots, shot);
    if (slotNo) btn.classList.add("is-used");
    btn.setAttribute(
      "aria-label",
      slotNo
        ? `Ảnh ${j + 1} — đang ở ô ${slotNo}`
        : `Ảnh ${j + 1} — chạm để xếp vào ô ${selected + 1}`
    );
    const canvas = renderThumbnail(document.createElement("canvas"), shot, state.filterId);
    canvas.className = "pb-thumb-img";
    btn.appendChild(canvas);
    if (slotNo) {
      const badge = document.createElement("span");
      badge.className = "pb-album-badge";
      badge.textContent = String(slotNo);
      btn.appendChild(badge);
    }
    btn.addEventListener("click", () => placeFromAlbum(j));
    return btn;
  });
  els.album.replaceChildren(...albumNodes);

  els.reviewCount.textContent = `${state.shots.filter(Boolean).length}/${req} ô`;
  els.albumCount.textContent = `${state.sessionShots.length} ảnh`;
  els.reviewHint.innerHTML =
    req === 1
      ? "Chạm một ảnh bên dưới để chọn vào khung."
      : `Chạm ảnh để xếp vào <strong>Ô ${selected + 1}</strong> — ảnh đã nằm trong khung sẽ đổi chỗ.`;
  refreshIcons();
}

function selectSlot(index) {
  if (state.counting) return;
  const req = getLayoutById(state.layoutId).shots;
  state.selectedSlot = Math.max(0, Math.min(index, req - 1));
  renderThumbs();
}

function placeFromAlbum(photoIndex) {
  if (state.counting) return;
  const photo = state.sessionShots[photoIndex];
  if (!photo) return;
  const req = getLayoutById(state.layoutId).shots;
  const selected = Math.max(0, Math.min(state.selectedSlot, req - 1));
  const result = placePhoto(state.shots, selected, photo);
  state.shots = result.slots;
  state.selectedSlot = result.nextSlot;
  state.blob = null;
  renderThumbs();
  updatePreview();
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

function setSlotPhoto(slot, photo) {
  const old = state.shots[slot];
  const idx = old ? state.sessionShots.indexOf(old) : -1;
  if (idx >= 0) state.sessionShots[idx] = photo;
  else state.sessionShots.push(photo);
  if (old) state.shots = state.shots.map((entry) => (entry === old ? photo : entry));
  state.shots[slot] = photo;
  state.selectedSlot = slot;
  state.blob = null;
}

async function runCaptureSequence({ count, targetSlot = null } = {}) {
  const isRetake = targetSlot !== null;
  if (state.counting) return;
  if (!state.stream || !els.video.videoWidth) {
    toast(
      isRetake
        ? "Camera chưa sẵn sàng để chụp lại."
        : "Camera chưa sẵn sàng — hãy thử lại hoặc tải ảnh lên nhé."
    );
    return;
  }
  const total = isRetake ? 1 : Math.max(1, count || state.shotCount);
  state.counting = true;
  state.cancelRequested = false;
  state.zoomed = false;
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
      total > 1 ? `Ảnh ${k + 1}/${total}` : isRetake ? "Chuẩn bị chụp lại" : "Chuẩn bị tạo dáng";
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
    if (isRetake && state.mode === "review" && state.sessionShots.length) {
      enterReview();
    } else {
      state.sessionShots = [];
      state.shots = new Array(getLayoutById(state.layoutId).shots).fill(null);
      state.selectedSlot = 0;
      goLive();
    }
    return;
  }

  if (isRetake) {
    setSlotPhoto(targetSlot, captured[0]);
    renderThumbs();
    updatePreview();
    syncUI();
    toast("Đã chụp lại ảnh.");
    return;
  }

  state.sessionShots = captured;
  state.shots = autoFillSlots(getLayoutById(state.layoutId).shots, captured);
  state.selectedSlot = 0;
  state.blob = null;
  enterReview();
}

async function retakeSlot(i) {
  if (state.counting) return;
  if (!state.stream || !els.video.videoWidth) {
    toast("Camera chưa sẵn sàng để chụp lại.");
    return;
  }
  await runCaptureSequence({ count: 1, targetSlot: i });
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
    toast(`Bộ ảnh đã đủ ${MAX_SHOTS} ảnh — chạm từng ô khung để thay ảnh khác.`);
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
    let slot = state.selectedSlot;
    for (const photo of loaded) {
      const result = placePhoto(state.shots, slot, photo);
      state.shots = result.slots;
      slot = result.nextSlot;
    }
    state.selectedSlot = slot;
    renderThumbs();
    updatePreview();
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
  toast(`Đã thêm ${loaded.length} ảnh — còn ${state.shotCount - state.sessionShots.length} ảnh nữa để hoàn tất lượt chụp.`);
}

async function replaceSlotFromFile(slot, file) {
  if (!isImageFile(file)) {
    toast("Hãy chọn một tệp ảnh (JPG, PNG, WEBP…).");
    return;
  }
  try {
    const photo = await loadImageToCanvas(file);
    setSlotPhoto(slot, photo);
    if (state.mode === "review") {
      renderThumbs();
      updatePreview();
      syncUI();
    } else {
      enterReview();
    }
  } catch {
    toast("Không đọc được ảnh này. Hãy thử ảnh khác nhé.");
  }
}

async function onFilesPicked() {
  const files = Array.from(els.fileInput.files || []);
  const replaceSlot = state.pendingReplaceSlot;
  state.pendingReplaceSlot = null;
  els.fileInput.value = "";
  if (!files.length) return;
  if (replaceSlot !== null) await replaceSlotFromFile(replaceSlot, files[0]);
  else await handleUploads(files);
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
  state.zoomed = false;
  els.viewfinder.scrollTop = 0;
  els.review.hidden = false;
  renderThumbs();
  updatePreview();
  syncUI();
  if (window.matchMedia("(max-width: 920px)").matches) {
    els.viewfinder.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function goLive() {
  state.mode = "live";
  state.zoomed = false;
  state.blob = null;
  syncUI();
}

function resetAll() {
  if (state.counting) return;
  state.sessionShots = [];
  state.shots = new Array(getLayoutById(state.layoutId).shots).fill(null);
  state.selectedSlot = 0;
  state.blob = null;
  state.pendingReplaceSlot = null;
  goLive();
  toast("Đã xoá ảnh, sẵn sàng cho lượt mới.");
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
  else if (state.cameraError) vf = "error";
  else vf = "loading";

  els.viewfinder.dataset.mode = vf;
  els.viewfinder.dataset.layout = state.layoutId;
  els.guides.hidden = vf !== "live";
  els.previewChip.hidden = vf !== "preview";
  els.zoomBtn.hidden = vf !== "preview";
  els.stateOverlay.hidden = !(vf === "loading" || vf === "error");
  els.stateUpload.hidden = vf !== "error";
  if (vf === "loading") els.stateText.textContent = "Đang mở camera…";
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
  els.resetBtn.disabled =
    state.counting || (state.mode === "live" && uploaded === 0 && filled === 0);
  els.review.hidden = state.mode !== "review";
  els.cancelBtn.hidden = !state.counting;
  if (!state.counting) els.poseChip.hidden = true;
  if (!state.stream) els.video.style.filter = "";

  const shootDisabled = state.counting || (state.mode === "live" && !hasStream);
  els.shootBtn.disabled = shootDisabled;
  if (state.counting) {
    els.shootLabel.textContent = "Đang chụp…";
    els.shootSub.textContent = "Bấm Huỷ để dừng lại";
  } else if (state.mode === "review") {
    els.shootLabel.textContent = "Chụp lại tất cả";
    els.shootSub.textContent = "Xoá lượt chụp hiện tại và quay lại camera";
  } else if (!hasStream) {
    els.shootLabel.textContent = state.cameraError ? "Chưa có camera" : "Đang mở camera…";
    els.shootSub.textContent = state.cameraError ? "Tải ảnh lên để tạo photostrip" : "Vui lòng đợi trong giây lát";
  } else {
    els.shootLabel.textContent = `Chụp ${state.shotCount} ảnh`;
    els.shootSub.textContent = "Đếm ngược 3 · 2 · 1 rồi chụp liên tiếp";
  }

  const uploadLabel = els.uploadBtn.querySelector("span");
  if (uploadLabel) uploadLabel.textContent = state.mode === "review" ? "Thêm ảnh" : "Tải ảnh lên";
  els.viewfinder.classList.toggle("is-zoomed", state.mode === "review" && state.zoomed);
  const zoomLabel = els.zoomBtn.querySelector("span");
  if (zoomLabel) zoomLabel.textContent = state.zoomed ? "Thu gọn" : "Phóng to";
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

function stopStream() {
  stopCropWatch();
  state.crop = null;
  els.video.style.transform = "";
  if (state.stream) {
    try {
      state.stream.getTracks().forEach((track) => track.stop());
    } catch {
      /* ignore */
    }
  }
  state.stream = null;
  els.video.srcObject = null;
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

async function initCamera(preferredId = "") {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    state.cameraError = "Trình duyệt không hỗ trợ camera. Bạn vẫn có thể tải ảnh lên để tạo photostrip.";
    state.stream = null;
    syncUI();
    return;
  }
  state.cameraError = "";
  stopStream();
  syncUI();

  let stream = null;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: buildCameraConstraints(preferredId) });
    } catch (err) {
      if (preferredId || (err && err.name === "OverconstrainedError")) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } else {
        throw err;
      }
    }
  } catch (err) {
    const denied = err && ["NotAllowedError", "SecurityError", "PermissionDeniedError"].includes(err.name);
    state.cameraError = denied
      ? "Bạn chưa cho phép dùng camera. Hãy cấp quyền camera cho trang này, hoặc tải ảnh lên để tạo photostrip."
      : "Không mở được camera trên thiết bị này. Bạn vẫn có thể tải ảnh lên để tạo photostrip.";
    state.stream = null;
    syncUI();
    return;
  }

  state.stream = stream;
  els.video.srcObject = stream;
  try {
    await els.video.play();
  } catch {
    /* autoplay muted is allowed; ignore */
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
  syncUI();
}

/* ---------------- init ---------------- */

function onShoot() {
  getAudio();
  if (state.counting) return;
  if (state.mode === "review") {
    resetAll();
    return;
  }
  if (!state.stream) {
    toast("Chưa có camera — hãy tải ảnh lên để tạo photostrip.");
    return;
  }
  runCaptureSequence({ count: state.shotCount });
}

function openFilePicker() {
  if (state.counting) return;
  state.pendingReplaceSlot = null;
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
  });
  els.dateToggle.addEventListener("change", () => {
    state.showDate = els.dateToggle.checked;
    updatePreview();
  });
  els.cameraSelect.addEventListener("change", () => initCamera(els.cameraSelect.value));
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
  els.zoomBtn.addEventListener("click", toggleZoom);
  els.preview.addEventListener("click", () => {
    if (state.mode === "review" && !state.counting) toggleZoom();
  });
  if (els.fullscreenBtn) {
    els.fullscreenBtn.addEventListener("click", onToggleFullscreen);
    document.addEventListener("fullscreenchange", syncFullscreenUi);
    document.addEventListener("webkitfullscreenchange", syncFullscreenUi);
    syncFullscreenUi();
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.counting) state.cancelRequested = true;
  });
  window.addEventListener("resize", applyLiveCrop);

  refreshIcons();
  syncUI();
  ensurePhotoboothFonts();
  initCamera();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
