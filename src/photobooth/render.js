// Canvas renderer for photobooth layouts, themes, filters and typography

import { formatShotDate, getFilterById, getLayoutById, getThemeById } from "./presets.js";

const DISPLAY_FONT = '"Cormorant Garamond", "Times New Roman", serif';
const BODY_FONT = '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
const DEFAULT_CAPTION = "Giáng Sinh An Lành";

export async function ensurePhotoboothFonts() {
  if (typeof document === "undefined" || !document.fonts || !document.fonts.load) return;
  const specs = [
    '600 64px "Cormorant Garamond"',
    'italic 600 64px "Cormorant Garamond"',
    '700 64px "Cormorant Garamond"',
    '500 24px "Be Vietnam Pro"',
    '600 16px "Be Vietnam Pro"',
  ];
  const sample = "Giáng Sinh An Lành 0123456789";
  try {
    await Promise.all(specs.map((spec) => document.fonts.load(spec, sample)));
    await document.fonts.ready;
  } catch {
    /* fonts fall back gracefully */
  }
}

function hexToRgb(hex) {
  const raw = String(hex || "").replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hasNativeRoundRect =
  typeof CanvasRenderingContext2D !== "undefined" &&
  typeof CanvasRenderingContext2D.prototype.roundRect === "function";

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  if (hasNativeRoundRect) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, rr);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* ---------------- filters ---------------- */

let ctxFilterCache = null;

function ctxFilterSupported() {
  if (ctxFilterCache === null) {
    ctxFilterCache =
      typeof CanvasRenderingContext2D !== "undefined" &&
      "filter" in CanvasRenderingContext2D.prototype;
  }
  return ctxFilterCache;
}

function applyPixelFallback(ctx, x, y, w, h, p) {
  const ix = Math.max(0, Math.floor(x));
  const iy = Math.max(0, Math.floor(y));
  const iw = Math.min(ctx.canvas.width - ix, Math.ceil(w + (x - ix)));
  const ih = Math.min(ctx.canvas.height - iy, Math.ceil(h + (y - iy)));
  if (iw <= 0 || ih <= 0) return;
  let img;
  try {
    img = ctx.getImageData(ix, iy, iw, ih);
  } catch {
    return;
  }
  const d = img.data;
  const sat = p.s ?? 1;
  const con = p.c ?? 1;
  const bri = p.b ?? 1;
  const sep = p.sep ?? 0;
  const gray = p.g ?? 0;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (gray > 0) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r += (l - r) * gray;
      g += (l - g) * gray;
      b += (l - b) * gray;
    }
    if (sep > 0) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r += (sr - r) * sep;
      g += (sg - g) * sep;
      b += (sb - b) * sep;
    }
    if (sat !== 1) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
    }
    if (con !== 1 || bri !== 1) {
      r = ((r / 255 - 0.5) * con + 0.5) * 255 * bri;
      g = ((g / 255 - 0.5) * con + 0.5) * 255 * bri;
      b = ((b / 255 - 0.5) * con + 0.5) * 255 * bri;
    }
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(img, ix, iy);
}

function drawFiltered(ctx, shot, x, y, w, h, filter) {
  if (!filter || filter.css === "none") {
    ctx.drawImage(shot, x, y, w, h);
    return;
  }
  if (ctxFilterSupported()) {
    ctx.save();
    ctx.filter = filter.css;
    ctx.drawImage(shot, x, y, w, h);
    ctx.restore();
    return;
  }
  ctx.drawImage(shot, x, y, w, h);
  applyPixelFallback(ctx, x, y, w, h, filter.params);
}

/* ---------------- paper & ornaments ---------------- */

function paintPaper(ctx, W, H, theme) {
  const dark = luminance(theme.bg[0]) < 0.5;
  const base = ctx.createLinearGradient(0, 0, W * 0.35, H);
  base.addColorStop(0, theme.bg[0]);
  base.addColorStop(1, theme.bg[1]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  const wash = ctx.createRadialGradient(W * 0.15, H * 0.05, 0, W * 0.15, H * 0.05, Math.max(W, H) * 0.6);
  wash.addColorStop(0, rgba(theme.accent, dark ? 0.16 : 0.1));
  wash.addColorStop(1, rgba(theme.accent, 0));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  const wash2 = ctx.createRadialGradient(W * 0.9, H * 0.96, 0, W * 0.9, H * 0.96, Math.max(W, H) * 0.55);
  wash2.addColorStop(0, rgba(theme.accentSoft, dark ? 0.12 : 0.08));
  wash2.addColorStop(1, rgba(theme.accentSoft, 0));
  ctx.fillStyle = wash2;
  ctx.fillRect(0, 0, W, H);

  const rnd = mulberry32(W * 31 + H);
  const count = Math.round((W * H) / 260);
  for (let i = 0; i < count; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const s = rnd() < 0.8 ? 1 : 1.8;
    const a = (dark ? 0.055 : 0.045) * rnd();
    ctx.fillStyle = dark ? `rgba(255, 244, 220, ${a})` : `rgba(70, 45, 20, ${a})`;
    ctx.fillRect(x, y, s, s);
  }

  const vg = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.3,
    W / 2,
    H / 2,
    Math.hypot(W, H) * 0.56
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, dark ? "rgba(0,0,0,0.34)" : "rgba(92,58,22,0.12)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function paintFrame(ctx, W, H, theme) {
  if (!theme.frame) return;
  ctx.save();
  ctx.strokeStyle = rgba(theme.trim, 0.5);
  ctx.lineWidth = 2;
  roundRectPath(ctx, 18, 18, W - 36, H - 36, 14);
  ctx.stroke();
  ctx.strokeStyle = rgba(theme.trim, 0.22);
  ctx.lineWidth = 1;
  roundRectPath(ctx, 27, 27, W - 54, H - 54, 10);
  ctx.stroke();
  ctx.restore();
}

function drawStar(ctx, cx, cy, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.32;
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : inner;
    const ang = -Math.PI / 2 + (i * Math.PI) / 4;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSnowflake(ctx, cx, cy, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ux * r, cy + uy * r);
    ctx.stroke();
    const bx = cx + ux * r * 0.62;
    const by = cy + uy * r * 0.62;
    for (const side of [-1, 1]) {
      const ba = a + side * (Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ba) * r * 0.3, by + Math.sin(ba) * r * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintScatter(ctx, W, H, theme) {
  const rnd = mulberry32(W + H * 13 + theme.id.length * 101);
  const count = Math.max(18, Math.round((W * H) / 17000));
  for (let i = 0; i < count; i += 1) {
    const x = 16 + rnd() * (W - 32);
    const y = 22 + rnd() * (H - 44);
    const r = 6 + rnd() * 8;
    const a = 0.08 + rnd() * 0.22;
    const color = rnd() < 0.65 ? theme.trim : theme.accent;
    if (theme.motif === "snow") drawSnowflake(ctx, x, y, r, color, a);
    else drawStar(ctx, x, y, r, color, a);
  }
}

function drawBulb(ctx, x, y, r, color) {
  ctx.fillStyle = "rgba(40, 26, 14, 0.6)";
  ctx.fillRect(x - r * 0.34, y - r * 1.52, r * 0.68, r * 0.58);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
  glow.addColorStop(0, rgba(color, 0.5));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function paintGarland(ctx, W, theme) {
  if (!theme.bulbs || !theme.bulbColors.length) return;
  const top = 16;
  const sag = 28;
  const x0 = -10;
  const x1 = W + 10;
  const cx = W / 2;
  const cy = top + sag * 2;
  const steps = Math.max(10, Math.round(W / 26));
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
      y: mt * mt * top + 2 * mt * t * cy + t * t * top,
    });
  }
  ctx.save();
  ctx.strokeStyle = rgba(theme.ink, 0.26);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();

  const radius = W > 1000 ? 7 : 6;
  let bi = 0;
  for (let i = 1; i < pts.length - 1; i += 2) {
    const p = pts[i];
    const color = theme.bulbColors[bi % theme.bulbColors.length];
    bi += 1;
    drawBulb(ctx, p.x, p.y + radius + 1.5, radius, color);
  }
}

/* ---------------- photos ---------------- */

function drawPhotoSlot(ctx, shot, slot, theme, filter, layout) {
  const single = layout.id === "single";
  const pad = single ? 0 : 10;
  const radius = 14;
  const mx = slot.x - pad;
  const my = slot.y - pad;
  const mw = slot.w + pad * 2;
  const mh = slot.h + pad * 2;

  ctx.save();
  ctx.shadowColor = theme.matShadow;
  ctx.shadowBlur = single ? 44 : 30;
  ctx.shadowOffsetY = single ? 18 : 12;
  ctx.fillStyle = theme.mat;
  roundRectPath(ctx, mx, my, mw, mh, radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = rgba(theme.ink, 0.1);
  ctx.lineWidth = 1;
  roundRectPath(ctx, mx + 0.5, my + 0.5, mw - 1, mh - 1, radius);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, slot.x, slot.y, slot.w, slot.h, 8);
  ctx.clip();
  if (shot) {
    ctx.fillStyle = "#1c130d";
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
    drawFiltered(ctx, shot, slot.x, slot.y, slot.w, slot.h, filter);
    const cx = slot.x + slot.w / 2;
    const cy = slot.y + slot.h / 2;
    const pg = ctx.createRadialGradient(cx, cy, Math.min(slot.w, slot.h) * 0.42, cx, cy, Math.hypot(slot.w, slot.h) * 0.56);
    pg.addColorStop(0, "rgba(0,0,0,0)");
    pg.addColorStop(1, "rgba(0,0,0,0.16)");
    ctx.fillStyle = pg;
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = rgba(theme.ink, 0.16);
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, slot.x, slot.y, slot.w, slot.h, 8);
  ctx.stroke();
  ctx.restore();
}

function drawTapeStrip(ctx, cx, cy, angle, theme) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = theme.tape;
  roundRectPath(ctx, -56, -15, 112, 30, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(-56, -15, 112, 6);
  ctx.strokeStyle = rgba(theme.ink, 0.1);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-56, -15);
  ctx.lineTo(-56, 15);
  ctx.moveTo(56, -15);
  ctx.lineTo(56, 15);
  ctx.stroke();
  ctx.restore();
}

function drawTape(ctx, layout, theme) {
  const slot = layout.slots[0];
  drawTapeStrip(ctx, slot.x + 86, slot.y + 6, -0.32, theme);
  drawTapeStrip(ctx, slot.x + slot.w - 86, slot.y + 6, 0.32, theme);
}

/* ---------------- typography ---------------- */

function drawText(ctx, text, x, y, opts) {
  const {
    style = "",
    weight = 500,
    size = 24,
    family = BODY_FONT,
    fill = "#fff",
    align = "center",
    letterSpacing = 0,
    maxWidth = 0,
  } = opts;
  ctx.save();
  ctx.font = `${style ? `${style} ` : ""}${weight} ${size}px ${family}`;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  if (letterSpacing && "letterSpacing" in ctx) ctx.letterSpacing = `${letterSpacing}px`;
  if (maxWidth > 0) ctx.fillText(text, x, y, maxWidth);
  else ctx.fillText(text, x, y);
  ctx.restore();
}

function drawRule(ctx, cx, y, half, theme) {
  ctx.save();
  ctx.strokeStyle = rgba(theme.trim, 0.65);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - half, y);
  ctx.lineTo(cx - 22, y);
  ctx.moveTo(cx + 22, y);
  ctx.lineTo(cx + half, y);
  ctx.stroke();
  ctx.restore();
  drawStar(ctx, cx, y, 8, theme.accent, 0.95);
}

function drawTitle(ctx, caption, cx, baseline, layout, theme) {
  const maxW = layout.width - (layout.id === "single" ? 210 : 130);
  let size = layout.titleSize;
  const fontFor = (s) => `italic 600 ${s}px ${DISPLAY_FONT}`;
  ctx.save();
  ctx.font = fontFor(size);
  while (size > Math.round(layout.titleSize * 0.5) && ctx.measureText(caption).width > maxW) {
    size -= 2;
    ctx.font = fontFor(size);
  }
  const width = Math.min(ctx.measureText(caption).width, maxW);
  ctx.fillStyle = theme.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(caption, cx, baseline, maxW + 2);
  ctx.restore();

  if (layout.id === "single") {
    const sy = baseline - size * 0.32;
    drawStar(ctx, cx - width / 2 - 42, sy, 15, theme.accent, 0.9);
    drawStar(ctx, cx + width / 2 + 42, sy, 15, theme.accent, 0.9);
    drawStar(ctx, cx - width / 2 - 70, sy + 16, 7, theme.trim, 0.7);
    drawStar(ctx, cx + width / 2 + 70, sy + 16, 7, theme.trim, 0.7);
  }
  return { width, size };
}

function paintText(ctx, layout, theme, opts) {
  const caption = String(opts.caption || "").trim() || DEFAULT_CAPTION;
  const showDate = opts.showDate !== false;
  const dateText = opts.dateText || formatShotDate();
  const W = layout.width;
  const cx = W / 2;
  const brand = "CÂY THÔNG KÝ ỨC";

  if (layout.id === "strip") {
    drawText(ctx, brand, cx, 76, { weight: 600, size: 16, letterSpacing: 5, fill: rgba(theme.sub, 0.95) });
    drawTitle(ctx, caption, cx, 138, layout, theme);
    drawRule(ctx, cx, 2082, 84, theme);
    if (showDate) drawText(ctx, dateText, cx, 2120, { weight: 500, size: 22, letterSpacing: 6, fill: theme.sub });
    return;
  }
  if (layout.id === "grid") {
    drawText(ctx, brand, cx, 78, { weight: 600, size: 18, letterSpacing: 6, fill: rgba(theme.sub, 0.95) });
    drawTitle(ctx, caption, cx, 154, layout, theme);
    drawRule(ctx, cx, 1122, 110, theme);
    if (showDate) drawText(ctx, dateText, cx, 1162, { weight: 500, size: 24, letterSpacing: 7, fill: theme.sub });
    return;
  }
  drawTitle(ctx, caption, cx, 826, layout, theme);
  if (showDate) drawText(ctx, dateText, cx, 896, { weight: 500, size: 26, letterSpacing: 7, fill: theme.sub });
  drawText(ctx, brand, cx, 964, { weight: 600, size: 16, letterSpacing: 5, fill: rgba(theme.sub, 0.95) });
}

function paintGrain(ctx, W, H, theme) {
  const rnd = mulberry32(W * 17 + H * 29 + 7);
  const dark = luminance(theme.bg[0]) < 0.5;
  const n = Math.round((W * H) / 420);
  for (let i = 0; i < n; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const a = 0.03 * rnd();
    ctx.fillStyle = dark ? `rgba(255, 245, 225, ${a})` : `rgba(50, 30, 10, ${a})`;
    ctx.fillRect(x, y, 1, 1);
  }
}

/* ---------------- public API ---------------- */

export function renderPhotobooth(canvas, opts = {}) {
  const layout = getLayoutById(opts.layoutId);
  const theme = getThemeById(opts.themeId);
  const filter = getFilterById(opts.filterId);
  const shots = Array.isArray(opts.shots) ? opts.shots.filter(Boolean) : [];

  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, layout.width, layout.height);

  paintPaper(ctx, layout.width, layout.height, theme);
  paintFrame(ctx, layout.width, layout.height, theme);
  paintScatter(ctx, layout.width, layout.height, theme);
  paintGarland(ctx, layout.width, theme);

  layout.slots.forEach((slot, i) => {
    const shot = shots.length ? shots[i % shots.length] : null;
    drawPhotoSlot(ctx, shot, slot, theme, filter, layout);
  });

  if (layout.id === "single") drawTape(ctx, layout, theme);
  paintText(ctx, layout, theme, opts);
  paintGrain(ctx, layout.width, layout.height, theme);

  return { width: layout.width, height: layout.height };
}

export function renderThumbnail(canvas, shot, filterId) {
  const filter = getFilterById(filterId);
  canvas.width = 240;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 240, 180);
  if (shot) drawFiltered(ctx, shot, 0, 0, 240, 180, filter);
  return canvas;
}
