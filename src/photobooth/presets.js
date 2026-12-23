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

function twoColumnGrid({ rows, x, y, w, h, colGap, rowGap }) {
  const slots = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      slots.push({
        x: x + col * (w + colGap),
        y: y + row * (h + rowGap),
        w,
        h,
      });
    }
  }
  return slots;
}

function filmRowSlots() {
  return Array.from({ length: 4 }, (_, i) => ({
    x: 84 + i * (340 + 24),
    y: 138,
    w: 340,
    h: 255,
  }));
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
    id: "grid6",
    name: "Lưới 2×3",
    desc: "6 ảnh · 2 cột",
    shots: 6,
    width: 1000,
    height: 1380,
    titleSize: 64,
    slots: twoColumnGrid({ rows: 3, x: 56, y: 206, w: 432, h: 324, colGap: 24, rowGap: 18 }),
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
    id: "grid8",
    name: "Dải 2×4",
    desc: "8 ảnh · 2 cột",
    shots: 8,
    width: 1000,
    height: 1720,
    titleSize: 64,
    slots: twoColumnGrid({ rows: 4, x: 56, y: 206, w: 432, h: 324, colGap: 24, rowGap: 16 }),
  },
  {
    id: "film",
    name: "Phim 35mm",
    desc: "4 ảnh · dải phim",
    shots: 4,
    width: 1600,
    height: 720,
    titleSize: 62,
    film: true,
    slots: filmRowSlots(),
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
  {
    id: "velvet",
    name: "Đỏ Nhung",
    bg: ["#8e1f2b", "#3b0a12"],
    ink: "#fff4dd",
    sub: "#efcfa8",
    accent: "#f3c56b",
    accentSoft: "#ef7d6a",
    trim: "#e0b45f",
    leaf: "#6fae7b",
    berry: "#f3c56b",
    mat: "#fff7e9",
    matShadow: "rgba(0, 0, 0, 0.42)",
    tape: "rgba(243, 197, 107, 0.38)",
    frame: true,
    frameStyle: "classic",
    bulbs: false,
    bulbColors: [],
    garland: "baubles",
    garlandColors: ["#f3c56b", "#ef7d6a", "#fff4dd", "#8fc29a"],
    pattern: "velvet",
    motif: "holly",
    motifDensity: 23000,
    corner: "holly",
  },
  {
    id: "peppermint",
    name: "Kẹo Bạc Hà",
    bg: ["#fff4ee", "#ffd9dc"],
    ink: "#5c1520",
    sub: "#a34855",
    accent: "#d93a45",
    accentSoft: "#f58f98",
    trim: "#d93a45",
    leaf: "#3f8a63",
    berry: "#d93a45",
    mat: "#fffdf8",
    matShadow: "rgba(92, 21, 32, 0.26)",
    tape: "rgba(217, 58, 69, 0.32)",
    frame: true,
    frameStyle: "scallop",
    bulbs: false,
    bulbColors: [],
    garland: "bunting",
    garlandColors: ["#d93a45", "#3f8a63", "#f7b7bd", "#fff7ec"],
    pattern: "candyStripes",
    motif: "peppermint",
    motifDensity: 30000,
    corner: "candy",
  },
  {
    id: "floral",
    name: "Vườn Hồng",
    bg: ["#ffe0ea", "#ffb3cf"],
    ink: "#5a1638",
    sub: "#9c3362",
    accent: "#d6296b",
    accentSoft: "#ff85ae",
    trim: "#ffd86e",
    leaf: "#78b58c",
    berry: "#d6296b",
    mat: "#fffaf6",
    matShadow: "rgba(90, 22, 56, 0.26)",
    tape: "rgba(255, 133, 174, 0.45)",
    frame: true,
    frameStyle: "scallop",
    bulbs: false,
    bulbColors: [],
    garland: "beads",
    garlandColors: ["#ffd86e", "#d6296b", "#fffaf6"],
    pattern: "floral",
    motif: "stars",
    motifDensity: 26000,
    corner: "flowers",
  },
  {
    id: "lilac",
    name: "Tím Mộng",
    bg: ["#7a58d6", "#2f1d66"],
    ink: "#fff5ff",
    sub: "#d9c9ff",
    accent: "#ffe27a",
    accentSoft: "#ff9ccf",
    trim: "#c9b4ff",
    mat: "#fff9ff",
    matShadow: "rgba(20, 10, 52, 0.42)",
    tape: "rgba(255, 226, 122, 0.4)",
    frame: true,
    frameStyle: "classic",
    bulbs: false,
    bulbColors: [],
    garland: "beads",
    garlandColors: ["#ffe27a", "#ff9ccf", "#fff5ff"],
    pattern: "clouds",
    motif: "celestial",
    motifDensity: 26000,
    corner: "moon",
  },
  {
    id: "gingham",
    name: "Ca-rô Đỏ",
    bg: ["#c92f35", "#8e1822"],
    ink: "#fff6e3",
    sub: "#ffd8b0",
    accent: "#f5c768",
    accentSoft: "#69a87c",
    trim: "#f2c14e",
    leaf: "#4f9468",
    berry: "#f5c768",
    mat: "#fffaf0",
    matShadow: "rgba(45, 8, 12, 0.4)",
    tape: "rgba(245, 199, 104, 0.4)",
    frame: true,
    frameStyle: "stitched",
    bulbs: false,
    bulbColors: [],
    garland: "baubles",
    garlandColors: ["#f5c768", "#69a87c", "#fff6e3", "#f08b73"],
    pattern: "gingham",
    motif: "holly",
    motifDensity: 24000,
    corner: "holly",
  },
  {
    id: "film35",
    name: "Phim 35mm",
    bg: ["#211c17", "#0a0806"],
    ink: "#fbf0dc",
    sub: "#cbb79a",
    accent: "#ff8f3d",
    accentSoft: "#ffd17a",
    trim: "#e9c48b",
    mat: "#f6eedc",
    matShadow: "rgba(0, 0, 0, 0.55)",
    tape: "rgba(233, 196, 139, 0.35)",
    frame: false,
    bulbs: false,
    bulbColors: [],
    garland: "none",
    pattern: "film",
    motif: "none",
    corner: "none",
    dateColor: "#ff9a4d",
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
