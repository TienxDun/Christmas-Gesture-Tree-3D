// Canvas renderer for photobooth layouts, themes, filters and typography

import { formatShotDate, getFilterById, getLayoutById, getThemeById } from "./presets.js?v=pb22";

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
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const sx = m && m.a ? m.a : 1;
  const sy = m && m.d ? m.d : 1;
  const ox = m ? m.e : 0;
  const oy = m ? m.f : 0;
  const ix = Math.max(0, Math.floor(x * sx + ox));
  const iy = Math.max(0, Math.floor(y * sy + oy));
  const iw = Math.min(ctx.canvas.width - ix, Math.ceil(w * sx));
  const ih = Math.min(ctx.canvas.height - iy, Math.ceil(h * sy));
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

  paintPattern(ctx, W, H, theme);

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

function paintPattern(ctx, W, H, theme) {
  switch (theme.pattern) {
    case "velvet":
      paintVelvet(ctx, W, H, theme);
      break;
    case "candyStripes":
      paintCandyStripes(ctx, W, H, theme);
      break;
    case "floral":
      paintFloral(ctx, W, H, theme);
      break;
    case "gingham":
      paintGingham(ctx, W, H, theme);
      break;
    case "film":
      paintFilmEdges(ctx, W, H, theme);
      break;
    case "clouds":
      paintClouds(ctx, W, H, theme);
      break;
    default:
      break;
  }
}

function paintVelvet(ctx, W, H, theme) {
  const bands = Math.max(8, Math.round(W / 72));
  const bw = W / bands;
  for (let i = 0; i < bands; i += 1) {
    const x = i * bw;
    const g = ctx.createLinearGradient(x, 0, x + bw, 0);
    g.addColorStop(0, "rgba(0, 0, 0, 0.26)");
    g.addColorStop(0.28, "rgba(255, 170, 150, 0.05)");
    g.addColorStop(0.5, "rgba(255, 205, 175, 0.16)");
    g.addColorStop(0.74, "rgba(0, 0, 0, 0.12)");
    g.addColorStop(1, "rgba(0, 0, 0, 0.3)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, bw + 1, H);
  }
  const top = ctx.createLinearGradient(0, 0, 0, Math.min(H * 0.22, 320));
  top.addColorStop(0, "rgba(255, 218, 176, 0.16)");
  top.addColorStop(1, "rgba(255, 218, 176, 0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, Math.min(H * 0.22, 320));
  ctx.save();
  ctx.fillStyle = rgba(theme.trim, 0.12);
  for (const fx of [W * 0.085, W * 0.915]) {
    ctx.fillRect(fx, 0, 2, H);
  }
  ctx.restore();
}

function paintCandyStripes(ctx, W, H, theme) {
  const D = Math.hypot(W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.PI / 4);
  const step = 76;
  for (let x = -D; x < D; x += step) {
    ctx.fillStyle = rgba(theme.accent, 0.075);
    ctx.fillRect(x, -D, step / 2, D * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
    ctx.fillRect(x + step / 2, -D, step / 2, D * 2);
  }
  ctx.restore();

  const rnd = mulberry32(W * 7 + H * 3);
  const dots = Math.round((W * H) / 22000);
  for (let i = 0; i < dots; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 1.6 + rnd() * 2.6;
    ctx.fillStyle = rnd() < 0.55 ? "rgba(255, 255, 255, 0.6)" : rgba(theme.accent, 0.18);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintFloral(ctx, W, H, theme) {
  const rnd = mulberry32(W * 5 + H * 11 + 23);
  const scale = Math.max(0.75, Math.min(1.4, Math.min(W, H) / 720));
  const count = Math.min(14, Math.max(5, Math.round((W * H) / 115000)));
  const petals = ["#fff4f8", "#ffd3e2", "#ff9dbb", "#ffc0d6"];
  const centers = [theme.accent, theme.trim, "#ffd86e"];
  const placed = [];
  for (let i = 0; i < count; i += 1) {
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      x = rnd() * W;
      y = rnd() * H;
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) > 150 * scale)) break;
    }
    placed.push({ x, y });
    const r = (28 + rnd() * 26) * scale;
    drawFlower(
      ctx,
      x,
      y,
      r,
      petals[i % petals.length],
      centers[i % centers.length],
      0.5,
      rnd() * Math.PI,
      theme.leaf
    );
  }
  const sparkles = Math.max(14, count * 2);
  for (let i = 0; i < sparkles; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    drawSparkle(ctx, x, y, 5 + rnd() * 7, rnd() < 0.6 ? "#fffafd" : theme.trim, 0.35 + rnd() * 0.3);
  }
}

function paintGingham(ctx, W, H, theme) {
  const step = Math.max(46, Math.round(Math.min(W, H) / 16));
  const band = step / 2;
  ctx.save();
  ctx.fillStyle = "rgba(255, 246, 230, 0.22)";
  for (let x = 0; x < W; x += step) ctx.fillRect(x, 0, band, H);
  ctx.fillStyle = "rgba(255, 246, 230, 0.16)";
  for (let y = 0; y < H; y += step) ctx.fillRect(0, y, W, band);
  ctx.fillStyle = rgba(theme.leaf, 0.2);
  for (let x = 0; x < W; x += step) ctx.fillRect(x + band, 0, 3, H);
  for (let y = 0; y < H; y += step) ctx.fillRect(0, y + band, W, 3);
  ctx.fillStyle = rgba(theme.trim, 0.16);
  for (let x = band / 2; x < W; x += step) ctx.fillRect(x, 0, 2, H);
  for (let y = band / 2; y < H; y += step) ctx.fillRect(0, y, W, 2);
  ctx.restore();
}

function paintFilmEdges(ctx, W, H, theme) {
  const holeW = 20;
  const holeH = 28;
  const pitch = 44;
  const offset = ((H % pitch) / 2) + 6;
  const holeAlpha = luminance(theme.mat) > 0.5 ? 0.88 : 0.3;
  for (const x of [16, W - 16 - holeW]) {
    for (let y = -pitch; y < H + pitch; y += pitch) {
      drawSprocketHole(ctx, x, y + offset, holeW, holeH, rgba(theme.mat, holeAlpha));
    }
  }
  ctx.save();
  ctx.strokeStyle = rgba(theme.trim, 0.22);
  ctx.lineWidth = 1.5;
  for (const x of [44, W - 44]) {
    ctx.beginPath();
    ctx.moveTo(x, 28);
    ctx.lineTo(x, H - 28);
    ctx.stroke();
  }
  ctx.restore();
  drawText(ctx, "CÂY THÔNG 400", 58, 36, {
    weight: 600,
    size: 13,
    letterSpacing: 3,
    fill: rgba(theme.sub, 0.78),
    align: "left",
  });
  drawText(ctx, "36 EXP", W - 58, 36, {
    weight: 600,
    size: 13,
    letterSpacing: 3,
    fill: rgba(theme.sub, 0.78),
    align: "right",
  });
  drawText(ctx, "▸ 12A", 58, H - 24, {
    weight: 600,
    size: 13,
    letterSpacing: 2,
    fill: rgba(theme.sub, 0.7),
    align: "left",
  });
  drawText(ctx, "▸ 12", W - 58, H - 24, {
    weight: 600,
    size: 13,
    letterSpacing: 2,
    fill: rgba(theme.accent, 0.82),
    align: "right",
  });
}

function paintClouds(ctx, W, H, theme) {
  const rnd = mulberry32(W * 3 + H * 7 + 5);
  const scale = Math.max(0.75, Math.min(1.4, Math.min(W, H) / 720));
  const puffs = Math.max(4, Math.round((W * H) / 340000));
  for (let i = 0; i < puffs; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = (80 + rnd() * 120) * scale;
    const color = rnd() < 0.5 ? "#ffffff" : theme.accentSoft;
    for (let j = 0; j < 4; j += 1) {
      const px = x + (rnd() - 0.5) * r * 1.6;
      const py = y + (rnd() - 0.5) * r * 0.5;
      const pr = r * (0.45 + rnd() * 0.4);
      const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0, rgba(color, 0.16));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const dots = Math.max(36, Math.round((W * H) / 9000));
  for (let i = 0; i < dots; i += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    ctx.fillStyle = rnd() < 0.65 ? "rgba(255, 255, 255, 0.55)" : rgba(theme.accent, 0.5);
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintFilmStripBackdrop(ctx, W, H, theme, layout) {
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, theme.bg[0]);
  base.addColorStop(1, theme.bg[1]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  const sheen = ctx.createLinearGradient(0, 0, 0, H);
  sheen.addColorStop(0, "rgba(255,255,255,0.07)");
  sheen.addColorStop(0.18, "rgba(255,255,255,0)");
  sheen.addColorStop(0.82, "rgba(0,0,0,0)");
  sheen.addColorStop(1, "rgba(0,0,0,0.25)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  const holeW = 22;
  const holeH = 34;
  const pitch = 48;
  const holeAlpha = luminance(theme.mat) > 0.5 ? 0.9 : 0.3;
  const topY = 22;
  const bottomY = H - 22 - holeH;
  const n = Math.floor((W - 64) / pitch);
  const startX = (W - ((n - 1) * pitch + holeW)) / 2;
  for (let i = 0; i < n; i += 1) {
    const x = startX + i * pitch;
    drawSprocketHole(ctx, x, topY, holeW, holeH, rgba(theme.mat, holeAlpha));
    drawSprocketHole(ctx, x, bottomY, holeW, holeH, rgba(theme.mat, holeAlpha));
  }

  ctx.save();
  ctx.strokeStyle = rgba(theme.trim, 0.22);
  ctx.lineWidth = 1.5;
  for (const y of [74, H - 74]) {
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(W - 34, y);
    ctx.stroke();
  }
  ctx.restore();

  drawText(ctx, "CÂY THÔNG 400", 86, 94, {
    weight: 600,
    size: 13,
    letterSpacing: 3,
    fill: rgba(theme.sub, 0.78),
    align: "left",
  });
  drawText(ctx, "35MM · 36 EXP", W - 86, 94, {
    weight: 600,
    size: 13,
    letterSpacing: 3,
    fill: rgba(theme.sub, 0.78),
    align: "right",
  });
  layout.slots.forEach((slot, i) => {
    drawText(ctx, `${i + 1}A`, slot.x + 4, 640, {
      weight: 600,
      size: 14,
      letterSpacing: 2,
      fill: rgba(theme.accent, 0.85),
      align: "left",
    });
  });
  drawText(ctx, "▸ 12", W - 86, 640, {
    weight: 600,
    size: 14,
    letterSpacing: 2,
    fill: rgba(theme.accent, 0.85),
    align: "right",
  });
}

function drawSprocketHole(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.fillStyle = color;
  roundRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.24);
  ctx.fill();
  ctx.restore();
}

function paintFrame(ctx, W, H, theme) {
  if (!theme.frame) return;
  const style = theme.frameStyle || "classic";
  ctx.save();
  if (style === "scallop") {
    ctx.strokeStyle = rgba(theme.trim, 0.55);
    ctx.lineWidth = 2;
    roundRectPath(ctx, 16, 16, W - 32, H - 32, 16);
    ctx.stroke();
    ctx.strokeStyle = rgba(theme.trim, 0.42);
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.setLineDash([0.1, 18]);
    roundRectPath(ctx, 29, 29, W - 58, H - 58, 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = rgba(theme.trim, 0.24);
    ctx.lineWidth = 1;
    roundRectPath(ctx, 40, 40, W - 80, H - 80, 9);
    ctx.stroke();
  } else if (style === "stitched") {
    ctx.strokeStyle = rgba(theme.trim, 0.5);
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, 18, 18, W - 36, H - 36, 14);
    ctx.stroke();
    ctx.strokeStyle = rgba(theme.ink, 0.45);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.setLineDash([12, 9]);
    roundRectPath(ctx, 29, 29, W - 58, H - 58, 10);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = rgba(theme.trim, 0.5);
    ctx.lineWidth = 2;
    roundRectPath(ctx, 18, 18, W - 36, H - 36, 14);
    ctx.stroke();
    ctx.strokeStyle = rgba(theme.trim, 0.22);
    ctx.lineWidth = 1;
    roundRectPath(ctx, 27, 27, W - 54, H - 54, 10);
    ctx.stroke();
  }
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

function drawSparkle(ctx, cx, cy, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.22;
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : inner;
    const ang = (i * Math.PI) / 4;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPeppermint(ctx, cx, cy, r, color, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#fffaf4";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  const wedges = 6;
  for (let i = 0; i < wedges; i += 1) {
    const a0 = (i * Math.PI * 2) / wedges;
    const a1 = a0 + Math.PI / wedges;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 0.96, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = "#fffaf4";
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#fffaf4";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(color, 0.45);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHolly(ctx, cx, cy, r, theme, alpha, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  const leaf = theme.leaf || "#3f7d55";
  for (const [ang, len, wid] of [
    [-0.85, r * 1.3, r * 0.48],
    [0, r * 1.45, r * 0.52],
    [0.85, r * 1.3, r * 0.48],
  ]) {
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(wid, -len * 0.45, 0, -len);
    ctx.quadraticCurveTo(-wid, -len * 0.45, 0, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.12);
    ctx.lineTo(0, -len * 0.82);
    ctx.stroke();
    ctx.restore();
  }
  const berry = theme.berry || theme.accent || "#d93a45";
  for (const [bx, by, br] of [
    [-r * 0.3, r * 0.12, r * 0.24],
    [r * 0.3, r * 0.12, r * 0.24],
    [0, r * 0.36, r * 0.26],
  ]) {
    ctx.fillStyle = berry;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBauble(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#f1cf88";
  ctx.fillRect(x - r * 0.28, y - r * 1.32, r * 0.56, r * 0.36);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.24, r * 0.34, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.98, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawFlower(ctx, cx, cy, r, petal, center, alpha, rot = 0, leafColor = null) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  if (leafColor) {
    ctx.globalAlpha = alpha * 0.8;
    ctx.fillStyle = leafColor;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.rotate(s * 0.9);
      ctx.beginPath();
      ctx.ellipse(r * 0.9, 0, r * 0.62, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = petal;
  const petals = 6;
  for (let i = 0; i < petals; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / petals);
    ctx.beginPath();
    ctx.ellipse(r * 0.56, 0, r * 0.46, r * 0.33, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = Math.min(1, alpha * 1.6);
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrescent(ctx, cx, cy, r, color, alpha, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.arc(r * 0.46, -r * 0.08, r * 0.82, 0, Math.PI * 2, true);
  ctx.fill("evenodd");
  ctx.restore();
}

function drawCandyCane(ctx, cx, cy, h, theme, flip = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(flip, 1);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h * 0.62);
    ctx.arc(h * 0.24, -h * 0.62, h * 0.24, Math.PI, 0, false);
    ctx.lineTo(h * 0.48, -h * 0.5);
  };
  const width = Math.max(10, h * 0.13);
  ctx.strokeStyle = "#fff8ef";
  ctx.lineWidth = width;
  trace();
  ctx.stroke();
  ctx.strokeStyle = theme.accent || "#d93a45";
  ctx.setLineDash([h * 0.09, h * 0.14]);
  trace();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function paintScatter(ctx, W, H, theme) {
  const motif = theme.motif || "stars";
  if (motif === "none") return;
  const rnd = mulberry32(W + H * 13 + theme.id.length * 101);
  const count = Math.max(18, Math.round((W * H) / (theme.motifDensity || 17000)));
  for (let i = 0; i < count; i += 1) {
    const x = 16 + rnd() * (W - 32);
    const y = 22 + rnd() * (H - 44);
    const r = 6 + rnd() * 8;
    const a = 0.08 + rnd() * 0.22;
    const color = rnd() < 0.65 ? theme.trim : theme.accent;
    if (motif === "snow") {
      drawSnowflake(ctx, x, y, r, color, a);
    } else if (motif === "holly") {
      if (rnd() < 0.55) {
        drawHolly(ctx, x, y, r * 0.85, theme, Math.min(0.55, a + 0.16), rnd() * Math.PI * 2);
      } else {
        drawSparkle(ctx, x, y, r * 0.7, theme.trim, Math.min(0.6, a + 0.2));
      }
    } else if (motif === "peppermint") {
      if (rnd() < 0.55) {
        drawPeppermint(ctx, x, y, r * 0.95, theme.accent, Math.min(0.72, a + 0.3));
      } else {
        drawSparkle(ctx, x, y, r * 0.75, theme.trim, Math.min(0.55, a + 0.18));
      }
    } else if (motif === "celestial") {
      if (rnd() < 0.45) {
        drawCrescent(ctx, x, y, r * 1.15, theme.accent, Math.min(0.65, a + 0.25), -0.5 + rnd());
      } else if (rnd() < 0.5) {
        drawSparkle(ctx, x, y, r * 0.8, theme.trim, Math.min(0.6, a + 0.2));
      } else {
        drawStar(ctx, x, y, r * 0.55, rnd() < 0.5 ? theme.accentSoft : theme.trim, Math.min(0.55, a + 0.18));
      }
    } else {
      drawStar(ctx, x, y, r, color, a);
    }
  }
}

function paintCorners(ctx, W, H, theme, layout) {
  const style = theme.corner;
  if (!style || style === "none") return;
  const hasTop = layout.id !== "single";
  if (style === "holly") {
    drawHolly(ctx, 88, H - 88, 24, theme, 0.9, 0.35);
    drawHolly(ctx, W - 88, H - 88, 24, theme, 0.9, -0.35);
    if (hasTop) {
      drawHolly(ctx, 84, 98, 18, theme, 0.8, -0.25);
      drawHolly(ctx, W - 84, 98, 18, theme, 0.8, 0.25);
    }
  } else if (style === "candy") {
    const caneY = hasTop ? 144 : H - 62;
    drawCandyCane(ctx, 84, caneY, 104, theme, 1);
    drawCandyCane(ctx, W - 84, caneY, 104, theme, -1);
    drawPeppermint(ctx, 88, H - 88, 22, theme.accent, 0.95);
    drawPeppermint(ctx, W - 88, H - 88, 22, theme.accent, 0.95);
    drawSparkle(ctx, 122, H - 118, 9, theme.trim, 0.85);
    drawSparkle(ctx, W - 122, H - 118, 9, theme.trim, 0.85);
  } else if (style === "flowers") {
    drawFlower(ctx, 94, H - 104, 42, "#fff6fb", theme.trim, 0.92, 0.2, theme.leaf);
    drawFlower(ctx, W - 94, H - 104, 36, "#ff9dbb", "#fff6fb", 0.9, 0.5, theme.leaf);
    drawSparkle(ctx, 160, H - 134, 10, "#fffafd", 0.9);
    drawSparkle(ctx, W - 156, H - 130, 10, "#fffafd", 0.9);
    if (hasTop) {
      drawFlower(ctx, 82, 92, 28, "#ffd3e2", theme.accent, 0.88, 0.7, theme.leaf);
      drawFlower(ctx, W - 82, 92, 28, "#fff6fb", theme.trim, 0.88, 0.1, theme.leaf);
    }
  } else if (style === "moon") {
    drawCrescent(ctx, 94, H - 102, 30, theme.accent, 0.95, -0.5);
    drawCrescent(ctx, W - 94, H - 102, 22, theme.accentSoft, 0.85, 0.6);
    drawStar(ctx, 138, H - 136, 9, theme.trim, 0.85);
    drawSparkle(ctx, 66, H - 146, 8, theme.accentSoft, 0.85);
    if (hasTop) {
      drawCrescent(ctx, 90, 94, 24, theme.accent, 0.9, 0.55);
      drawStar(ctx, 130, 128, 8, theme.trim, 0.8);
      drawSparkle(ctx, W - 88, 92, 12, theme.accentSoft, 0.85);
      drawStar(ctx, W - 134, 124, 7, theme.trim, 0.75);
    }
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
  const style = theme.garland || (theme.bulbs && theme.bulbColors.length ? "bulbs" : "none");
  if (style === "none") return;
  const top = style === "bulbs" ? 16 : style === "bunting" ? 10 : 12;
  const sag = style === "bulbs" ? 28 : style === "bunting" ? 14 : 16;
  const x0 = -10;
  const x1 = W + 10;
  const cx = W / 2;
  const cy = top + sag * 2;
  const steps = Math.max(10, Math.round(W / (style === "beads" ? 14 : 26)));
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
  ctx.strokeStyle = rgba(theme.ink, style === "bulbs" ? 0.26 : 0.35);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();

  const colors = theme.garlandColors || theme.bulbColors || [theme.accent, theme.accentSoft];

  if (style === "bulbs") {
    const radius = W > 1000 ? 7 : 6;
    let bi = 0;
    for (let i = 1; i < pts.length - 1; i += 2) {
      const p = pts[i];
      const color = theme.bulbColors[bi % theme.bulbColors.length];
      bi += 1;
      drawBulb(ctx, p.x, p.y + radius + 1.5, radius, color);
    }
    return;
  }

  if (style === "baubles") {
    const radius = W > 1000 ? 10 : 8;
    const hang = 8;
    const spacing = W > 1000 ? 4 : 4;
    let bi = 0;
    for (let i = 2; i < pts.length - 1; i += spacing) {
      const p = pts[i];
      const color = colors[bi % colors.length];
      bi += 1;
      ctx.save();
      ctx.strokeStyle = rgba(theme.trim, 0.75);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y + hang);
      ctx.stroke();
      ctx.restore();
      drawBauble(ctx, p.x, p.y + hang + radius, radius, color, 0.96);
    }
    return;
  }

  if (style === "bunting") {
    const w = W > 1000 ? 22 : 18;
    const h = W > 1000 ? 30 : 26;
    let bi = 0;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const p = pts[i];
      const color = colors[bi % colors.length];
      bi += 1;
      ctx.save();
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y);
      ctx.lineTo(p.x + w / 2, p.y);
      ctx.lineTo(p.x, p.y + h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (style === "beads") {
    const radius = W > 1000 ? 4.4 : 3.8;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const p = pts[i];
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.arc(p.x - 1.1, p.y + 0.8, radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
      if (i % 7 === 0) {
        ctx.save();
        ctx.strokeStyle = rgba(theme.trim, 0.65);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 2 + radius);
        ctx.lineTo(p.x, p.y + 12);
        ctx.stroke();
        ctx.restore();
        drawStar(ctx, p.x, p.y + 20, 7, theme.accent, 0.92);
      }
    }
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
  const dateFill = theme.dateColor || theme.sub;

  if (layout.film) {
    drawText(ctx, brand, cx, 94, { weight: 600, size: 15, letterSpacing: 5, fill: rgba(theme.sub, 0.95) });
    drawTitle(ctx, caption, cx, 478, layout, theme);
    drawRule(ctx, cx, 516, 86, theme);
    if (showDate) drawText(ctx, dateText, cx, 558, { weight: 500, size: 22, letterSpacing: 6, fill: dateFill });
    return;
  }
  if (layout.id === "strip") {
    drawText(ctx, brand, cx, 76, { weight: 600, size: 16, letterSpacing: 5, fill: rgba(theme.sub, 0.95) });
    drawTitle(ctx, caption, cx, 138, layout, theme);
    drawRule(ctx, cx, 2082, 84, theme);
    if (showDate) drawText(ctx, dateText, cx, 2120, { weight: 500, size: 22, letterSpacing: 6, fill: dateFill });
    return;
  }
  if (layout.id === "grid6" || layout.id === "grid8") {
    drawText(ctx, brand, cx, 76, { weight: 600, size: 16, letterSpacing: 5, fill: rgba(theme.sub, 0.95) });
    drawTitle(ctx, caption, cx, 148, layout, theme);
    drawRule(ctx, cx, layout.height - 116, 84, theme);
    if (showDate) drawText(ctx, dateText, cx, layout.height - 76, { weight: 500, size: 22, letterSpacing: 6, fill: dateFill });
    return;
  }
  if (layout.id === "grid") {
    drawText(ctx, brand, cx, 78, { weight: 600, size: 18, letterSpacing: 6, fill: rgba(theme.sub, 0.95) });
    drawTitle(ctx, caption, cx, 154, layout, theme);
    drawRule(ctx, cx, 1122, 110, theme);
    if (showDate) drawText(ctx, dateText, cx, 1162, { weight: 500, size: 24, letterSpacing: 7, fill: dateFill });
    return;
  }
  drawTitle(ctx, caption, cx, 826, layout, theme);
  if (showDate) drawText(ctx, dateText, cx, 896, { weight: 500, size: 26, letterSpacing: 7, fill: dateFill });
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
  const scale = Math.max(1, Number(opts.scale) || 1);
  const W = layout.width;
  const H = layout.height;

  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  if (layout.film) {
    paintFilmStripBackdrop(ctx, layout.width, layout.height, theme, layout);
  } else {
    paintPaper(ctx, layout.width, layout.height, theme);
    paintFrame(ctx, layout.width, layout.height, theme);
    paintScatter(ctx, layout.width, layout.height, theme);
    paintCorners(ctx, layout.width, layout.height, theme, layout);
    paintGarland(ctx, layout.width, theme);
  }

  layout.slots.forEach((slot, i) => {
    const shot = shots.length ? shots[i % shots.length] : null;
    drawPhotoSlot(ctx, shot, slot, theme, filter, layout);
  });

  if (layout.id === "single") drawTape(ctx, layout, theme);
  paintText(ctx, layout, theme, opts);
  paintGrain(ctx, W, H, theme);

  return { width: W, height: H };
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
