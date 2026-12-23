// Pure presets and geometry for the standalone photobooth page

function verticalSlots({ count, x, y, w, h, gap }) {
  const slots = [];
  for (let i = 0; i < count; i += 1) {
    slots.push({ x, y: y + i * (h + gap), w, h });
  }
  return slots;
}

function gridSlots() {
  const x0 = 64;
  const y0 = 206;
  const w = 564;
  const h = 423;
  const gap = 24;
  return [
    { x: x0, y: y0, w, h },
    { x: x0 + w + gap, y: y0, w, h },
    { x: x0, y: y0 + h + gap, w, h },
    { x: x0 + w + gap, y: y0 + h + gap, w, h },
  ];
}

export const LAYOUTS = [
  {
    id: "strip",
    name: "Thanh dài",
    desc: "4 ảnh dọc",
    shots: 4,
    width: 720,
    height: 2170,
    titleSize: 62,
    slots: verticalSlots({ count: 4, x: 60, y: 174, w: 600, h: 450, gap: 20 }),
  },
  {
    id: "grid",
    name: "Lưới 2×2",
    desc: "4 ảnh · 2 hàng",
    shots: 4,
    width: 1280,
    height: 1200,
    titleSize: 78,
    slots: gridSlots(),
  },
  {
    id: "single",
    name: "Ảnh đơn",
    desc: "1 khung Polaroid",
    shots: 1,
    width: 1000,
    height: 1010,
    titleSize: 88,
    slots: [{ x: 84, y: 84, w: 832, h: 624 }],
  },
];

export const THEMES = [
  {
    id: "warm",
    name: "Ấm áp",
    bg: ["#fbf3e4", "#f1e2c8"],
    ink: "#33200f",
    sub: "#8a6848",
    accent: "#c0472e",
    accentSoft: "#e0a463",
    trim: "#c99546",
    mat: "#fffdf7",
    matShadow: "rgba(51, 32, 15, 0.24)",
    tape: "rgba(228, 190, 132, 0.62)",
    frame: null,
    bulbs: true,
    bulbColors: ["#d0553a", "#d9a441", "#3b7a5c"],
    motif: "stars",
  },
  {
    id: "pine",
    name: "Rừng thông",
    bg: ["#15382c", "#0b1f18"],
    ink: "#f6ecd4",
    sub: "#bbb093",
    accent: "#e6b96b",
    accentSoft: "#d2644f",
    trim: "#d9b46c",
    mat: "#f8f0de",
    matShadow: "rgba(0, 0, 0, 0.42)",
    tape: "rgba(217, 180, 108, 0.45)",
    frame: true,
    bulbs: true,
    bulbColors: ["#e6b96b", "#d2644f", "#f6ecd4"],
    motif: "stars",
  },
  {
    id: "frost",
    name: "Tuyết bạc",
    bg: ["#f5fafc", "#dde9ef"],
    ink: "#223a4f",
    sub: "#5f7b90",
    accent: "#2e7896",
    accentSoft: "#8fbfd3",
    trim: "#8fb3c4",
    mat: "#ffffff",
    matShadow: "rgba(34, 58, 79, 0.22)",
    tape: "rgba(176, 208, 222, 0.6)",
    frame: true,
    bulbs: false,
    bulbColors: [],
    motif: "snow",
  },
  {
    id: "night",
    name: "Đêm sao",
    bg: ["#17294a", "#091326"],
    ink: "#fbf1dd",
    sub: "#b6bfd2",
    accent: "#f0bb6b",
    accentSoft: "#e0604d",
    trim: "#e8c07a",
    mat: "#f7efdf",
    matShadow: "rgba(0, 0, 0, 0.46)",
    tape: "rgba(240, 187, 107, 0.4)",
    frame: true,
    bulbs: true,
    bulbColors: ["#f0bb6b", "#e0604d", "#fff3d6"],
    motif: "stars",
  },
];

export const FILTERS = [
  { id: "original", name: "Nguyên bản", css: "none", params: { b: 1, c: 1, s: 1, sep: 0, g: 0 } },
  {
    id: "warm",
    name: "Ấm áp",
    css: "saturate(1.12) contrast(1.04) brightness(1.04) sepia(0.14)",
    params: { b: 1.04, c: 1.04, s: 1.12, sep: 0.14, g: 0 },
  },
  {
    id: "film",
    name: "Phim cũ",
    css: "sepia(0.3) contrast(1.1) brightness(0.98) saturate(0.88)",
    params: { b: 0.98, c: 1.1, s: 0.88, sep: 0.3, g: 0 },
  },
  {
    id: "winter",
    name: "Mùa đông",
    css: "saturate(0.95) brightness(1.07) contrast(1.02) hue-rotate(6deg)",
    params: { b: 1.07, c: 1.02, s: 0.95, sep: 0, g: 0 },
  },
  {
    id: "christmas",
    name: "Giáng sinh",
    css: "saturate(1.32) contrast(1.08) brightness(1.03)",
    params: { b: 1.03, c: 1.08, s: 1.32, sep: 0, g: 0 },
  },
  {
    id: "mono",
    name: "Đen trắng",
    css: "grayscale(1) contrast(1.12) brightness(1.02)",
    params: { b: 1.02, c: 1.12, s: 1, sep: 0, g: 1 },
  },
  {
    id: "ccd",
    name: "CCD 2005",
    css: "contrast(1.16) saturate(1.3) brightness(1.06) hue-rotate(5deg)",
    params: { b: 1.06, c: 1.16, s: 1.3, sep: 0, g: 0 },
  },
  {
    id: "retro98",
    name: "Phim 98",
    css: "sepia(0.28) contrast(1.14) saturate(1.3) brightness(1.04) hue-rotate(8deg)",
    params: { b: 1.04, c: 1.14, s: 1.3, sep: 0.28, g: 0 },
  },
  {
    id: "gold",
    name: "Vàng 35mm",
    css: "sepia(0.16) saturate(1.36) contrast(1.06) brightness(1.07) hue-rotate(-8deg)",
    params: { b: 1.07, c: 1.06, s: 1.36, sep: 0.16, g: 0 },
  },
  {
    id: "dreamy",
    name: "Mơ màng",
    css: "brightness(1.1) contrast(0.88) saturate(1.12) sepia(0.12) hue-rotate(-10deg)",
    params: { b: 1.1, c: 0.88, s: 1.12, sep: 0.12, g: 0 },
  },
  {
    id: "clean",
    name: "Trong veo",
    css: "brightness(1.12) contrast(0.96) saturate(0.94) hue-rotate(4deg)",
    params: { b: 1.12, c: 0.96, s: 0.94, sep: 0, g: 0 },
  },
  {
    id: "party",
    name: "Đêm tiệc",
    css: "contrast(1.2) saturate(1.4) brightness(0.98) hue-rotate(-14deg)",
    params: { b: 0.98, c: 1.2, s: 1.4, sep: 0, g: 0 },
  },
];

export function getLayoutById(id) {
  return LAYOUTS.find((layout) => layout.id === id) || LAYOUTS[0];
}

export function getThemeById(id) {
  return THEMES.find((theme) => theme.id === id) || THEMES[0];
}

export function getFilterById(id) {
  return FILTERS.find((filter) => filter.id === id) || FILTERS[0];
}

export function formatShotDate(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
