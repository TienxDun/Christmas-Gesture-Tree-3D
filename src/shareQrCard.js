// Gift-tag share card (640×960) with a rounded-dot QR code, ported from docs/qr-studio.html.

import qrcode from "./vendor/qrcode-generator.js?v=qr1";

const CARD_W = 640;
const CARD_H = 960;
const QR_BOX = 468;
const QR_QUIET = 4;
const PINE = "#0e3b2e";
const RED = "#8c1a20";
const TAU = Math.PI * 2;

const SNOW = [
  [24, 140, 1.8, 0.5], [616, 200, 1.6, 0.45], [22, 500, 1.5, 0.4], [618, 560, 1.8, 0.5],
  [20, 780, 1.4, 0.4], [620, 850, 1.7, 0.5], [140, 30, 1.5, 0.45], [470, 26, 1.7, 0.5],
  [200, 938, 1.5, 0.4], [430, 942, 1.4, 0.4],
];

const FONT_SPECS = [
  'italic 700 52px "Cormorant Garamond"',
  '600 14px "Be Vietnam Pro"',
  '600 27px "Be Vietnam Pro"',
  '400 17px "Be Vietnam Pro"',
];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function star4(ctx, cx, cy, R, fill) {
  const r = R * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? R : r;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1, R * 0.1);
  ctx.strokeStyle = fill;
  ctx.stroke();
  ctx.fill();
}

function snow(ctx) {
  for (const [x, y, r, a] of SNOW) {
    ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}

function inFinder(r, c, n) {
  return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
}

function drawQr(ctx, { x, y, size, qr }) {
  const n = qr.getModuleCount();
  const u = size / (n + QR_QUIET * 2);
  const ox = x + QR_QUIET * u;
  const oy = y + QR_QUIET * u;

  ctx.fillStyle = PINE;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (!qr.isDark(r, c) || inFinder(r, c, n)) continue;
      ctx.beginPath();
      ctx.arc(ox + (c + 0.5) * u, oy + (r + 0.5) * u, u * 0.435, 0, TAU);
      ctx.fill();
    }
  }

  const origins = [[0, 0], [0, n - 7], [n - 7, 0]];
  for (const [r0, c0] of origins) {
    const ex = ox + c0 * u;
    const ey = oy + r0 * u;
    ctx.fillStyle = RED;
    rr(ctx, ex, ey, 7 * u, 7 * u, 2.1 * u);
    ctx.fill();
    ctx.fillStyle = "#fffaf0";
    rr(ctx, ex + u, ey + u, 5 * u, 5 * u, 1.35 * u);
    ctx.fill();
    ctx.fillStyle = RED;
    rr(ctx, ex + 2 * u, ey + 2 * u, 3 * u, 3 * u, 0.95 * u);
    ctx.fill();
  }
}

export function renderShareCard(canvas, link) {
  if (!canvas) return false;
  let qr;
  try {
    qr = qrcode(0, "M");
    qr.addData(link);
    qr.make();
  } catch {
    return false;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  canvas.width = CARD_W;
  canvas.height = CARD_H;

  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, "#16322a");
  bg.addColorStop(1, "#0b1512");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  snow(ctx);

  // card body
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  rr(ctx, 46, 56, 548, 848, 38);
  ctx.fillStyle = "#fffaf0";
  ctx.fill();
  ctx.restore();
  rr(ctx, 46, 56, 548, 848, 38);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#d9b56a";
  ctx.stroke();
  rr(ctx, 60, 70, 520, 820, 28);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(185, 145, 74, 0.45)";
  ctx.stroke();

  // hanging string + hole
  ctx.strokeStyle = "#b8862f";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(320, 100);
  ctx.quadraticCurveTo(322, 44, 356, 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(320, 100);
  ctx.quadraticCurveTo(318, 44, 284, 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(320, 104, 14, 0, TAU);
  ctx.fillStyle = "#0c1714";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#d9b56a";
  ctx.stroke();

  // text block
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const hasSpacing = "letterSpacing" in ctx;
  if (hasSpacing) ctx.letterSpacing = "5px";
  ctx.fillStyle = "#b08338";
  ctx.font = '600 14px "Be Vietnam Pro", sans-serif';
  ctx.fillText("MERRY CHRISTMAS", 323, 174);
  if (hasSpacing) ctx.letterSpacing = "0px";
  ctx.fillStyle = PINE;
  ctx.font = 'italic 700 52px "Cormorant Garamond", Georgia, serif';
  ctx.fillText("Cây Thông Ký Ức", 320, 236);
  ctx.strokeStyle = "rgba(176, 131, 56, 0.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(160, 266);
  ctx.lineTo(296, 266);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(344, 266);
  ctx.lineTo(480, 266);
  ctx.stroke();
  star4(ctx, 320, 266, 9, "#c9973f");

  drawQr(ctx, { x: 320 - QR_BOX / 2, y: 286, size: QR_BOX, qr });

  ctx.fillStyle = PINE;
  ctx.font = '600 27px "Be Vietnam Pro", sans-serif';
  ctx.fillText("Quét mã để mở cây thông", 320, 816);
  ctx.fillStyle = "#8a7758";
  ctx.font = '400 17px "Be Vietnam Pro", sans-serif';
  ctx.fillText("Gửi trọn một mùa Giáng sinh ấm áp", 320, 848);
  return true;
}

export function loadShareCardFonts() {
  if (!document.fonts || typeof document.fonts.load !== "function") {
    return Promise.resolve(false);
  }
  const missing = FONT_SPECS.filter((spec) => !document.fonts.check(spec));
  if (!missing.length) return Promise.resolve(false);
  return Promise.all(missing.map((spec) => document.fonts.load(spec))).then(
    () => true,
    () => false
  );
}
