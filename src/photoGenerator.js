export const DEFAULT_MEMORIES = [
  {
    id: "snow-forest",
    title: "Rừng thông đêm tuyết",
    date: "24.12.2025",
    wish: "Chúc mùa đông này luôn dịu dàng và bình yên.",
    scene: "forest",
    palette: ["#0c1f2e", "#1e4b63", "#7bc4d6", "#e8f7fb"],
  },
  {
    id: "hot-cocoa",
    title: "Ly cacao nóng mùa đông",
    date: "18.12.2025",
    wish: "Mong trái tim bạn luôn ấm áp như ly cacao đầu mùa.",
    scene: "cocoa",
    palette: ["#2c1512", "#6e2e23", "#d4854a", "#fce6c9"],
  },
  {
    id: "winter-chalet",
    title: "Ngôi nhà gỗ giữa đồi tuyết",
    date: "20.12.2025",
    wish: "Giáng sinh an lành bên những người thương yêu nhất.",
    scene: "chalet",
    palette: ["#10182b", "#2a3f66", "#f2b85e", "#fff4dc"],
  },
  {
    id: "glowing-lanterns",
    title: "Phố đèn lồng Giáng sinh",
    date: "22.12.2025",
    wish: "Mỗi ánh đèn là một điều ước nhỏ sớm thành hiện thực.",
    scene: "lanterns",
    palette: ["#231020", "#592238", "#f07e6e", "#ffe09d"],
  },
  {
    id: "northern-lights",
    title: "Đêm cực quang phương Bắc",
    date: "25.12.2025",
    wish: "Chúc năm mới rực rỡ và kỳ diệu như dải cực quang.",
    scene: "aurora",
    palette: ["#051021", "#12425e", "#4ee3c1", "#b089ff"],
  },
  {
    id: "cozy-fireplace",
    title: "Bên lò sưởi ấm áp",
    date: "24.12.2024",
    wish: "Hạnh phúc đôi khi chỉ là ngồi cạnh nhau nghe nhạc mùa đông.",
    scene: "fireplace",
    palette: ["#24100a", "#6b2618", "#ea8338", "#ffd88a"],
  },
  {
    id: "ferris-wheel",
    title: "Vòng quay lễ hội",
    date: "26.12.2025",
    wish: "Giữ mãi nụ cười và những chuyến đi thật vui vẻ.",
    scene: "ferris",
    palette: ["#121329", "#37306b", "#f48bb0", "#ffe7b3"],
  },
  {
    id: "eve-fireworks",
    title: "Pháo hoa đêm giao mùa",
    date: "31.12.2025",
    wish: "Tạm biệt năm cũ, đón năm mới ngập tràn may mắn!",
    scene: "fireworks",
    palette: ["#0b1024", "#24305e", "#f7c768", "#fff3d6"],
  },
];

const FRAME_STYLES = {
  gold: {
    bg: "#121714",
    bgAccent: "#1f241c",
    border: "#e2be6b",
    innerBorder: "rgba(246, 223, 157, 0.45)",
    corner: "#f4d990",
    titleColor: "#f7e8c1",
    dateColor: "rgba(228, 198, 128, 0.85)",
    wishColor: "#f2e4c2",
    backStamp: "#e2be6b",
  },
  rose: {
    bg: "#21101b",
    bgAccent: "#33182a",
    border: "#eba6be",
    innerBorder: "rgba(255, 222, 234, 0.48)",
    corner: "#fbd0df",
    titleColor: "#fdebf2",
    dateColor: "rgba(242, 179, 201, 0.88)",
    wishColor: "#fae3ec",
    backStamp: "#eba6be",
  },
  frost: {
    bg: "#0b1a29",
    bgAccent: "#142c42",
    border: "#8de8df",
    innerBorder: "rgba(182, 245, 255, 0.48)",
    corner: "#ccf8ff",
    titleColor: "#e8fbff",
    dateColor: "rgba(149, 224, 240, 0.88)",
    wishColor: "#dcf6fc",
    backStamp: "#8de8df",
  },
  polaroid: {
    bg: "#f6f0e4",
    bgAccent: "#ece2d0",
    border: "#dfd3bf",
    innerBorder: "rgba(74, 52, 32, 0.16)",
    corner: "#c99b56",
    titleColor: "#2c1e14",
    dateColor: "rgba(92, 66, 42, 0.76)",
    wishColor: "#4a3322",
    backStamp: "#b54236",
  },
};

function drawBokeh(ctx, x, y, w, h, color, count = 12) {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const bx = x + ((i * 61.37 + 0.17) % 1) * w;
    const by = y + ((i * 37.91 + 0.11) % 1) * h;
    const r = 10 + (i % 5) * 9;
    const grad = ctx.createRadialGradient(bx, by, 1, bx, by, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = 0.08 + (i % 4) * 0.035;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStars(ctx, x, y, w, h, count, color) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const sx = x + ((i * 73.17) % 1) * w;
    const sy = y + ((i * 41.89) % 1) * h;
    const r = 0.9 + (i % 3) * 0.85;
    ctx.globalAlpha = 0.45 + ((i * 19.3) % 0.5);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOrnateCorners(ctx, x, y, w, h, color, size = 18) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  const corners = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  corners.forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx + dx * size, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * size);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + dx * 6, cy + dy * 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawSnowflakeEmblem(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(-r * 0.24, -r * 0.78);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(r * 0.24, -r * 0.78);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSceneArtwork(ctx, memory, x, y, w, h) {
  const [c0, c1, c2, c3] = memory.palette;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, c0);
  sky.addColorStop(0.62, c1);
  sky.addColorStop(1, c2);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  switch (memory.scene) {
    case "forest": {
      drawStars(ctx, x, y, w, h * 0.6, 44, c3);
      const moonGlow = ctx.createRadialGradient(x + w * 0.72, y + h * 0.24, 18, x + w * 0.72, y + h * 0.24, 120);
      moonGlow.addColorStop(0, "rgba(232,247,251,0.95)");
      moonGlow.addColorStop(0.35, "rgba(123,196,214,0.35)");
      moonGlow.addColorStop(1, "rgba(123,196,214,0)");
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(x + w * 0.72, y + h * 0.24, 120, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#e8f6fb";
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.73);
      ctx.quadraticCurveTo(x + w * 0.35, y + h * 0.64, x + w, y + h * 0.75);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();

      const trees = [
        [0.18, 0.79, 58, 152],
        [0.36, 0.81, 74, 200],
        [0.62, 0.83, 64, 168],
        [0.84, 0.79, 52, 134],
      ];
      trees.forEach(([tx, ty, tw, th]) => {
        ctx.fillStyle = "#0e2c38";
        ctx.beginPath();
        ctx.moveTo(x + w * tx, y + h * ty - th);
        ctx.lineTo(x + w * tx - tw, y + h * ty);
        ctx.lineTo(x + w * tx + tw, y + h * ty);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(230,246,252,0.75)";
        ctx.beginPath();
        ctx.moveTo(x + w * tx, y + h * ty - th);
        ctx.lineTo(x + w * tx - tw * 0.34, y + h * ty - th * 0.66);
        ctx.lineTo(x + w * tx + tw * 0.34, y + h * ty - th * 0.66);
        ctx.closePath();
        ctx.fill();
      });
      drawBokeh(ctx, x, y, w, h, "#ffffff", 14);
      break;
    }

    case "cocoa": {
      const glow = ctx.createRadialGradient(x + w * 0.5, y + h * 0.45, 20, x + w * 0.5, y + h * 0.45, w * 0.7);
      glow.addColorStop(0, "rgba(255, 214, 150, 0.52)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = "#3c1c16";
      ctx.fillRect(x, y + h * 0.76, w, h * 0.24);
      drawBokeh(ctx, x, y, w, h * 0.65, "#ffcf8c", 10);

      ctx.strokeStyle = "rgba(255, 240, 222, 0.6)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      [0.42, 0.51, 0.6].forEach((sx, idx) => {
        ctx.beginPath();
        ctx.moveTo(x + w * sx, y + h * 0.45);
        ctx.bezierCurveTo(
          x + w * sx - 18,
          y + h * 0.34,
          x + w * sx + 18,
          y + h * 0.24,
          x + w * sx + (idx - 1) * 8,
          y + h * 0.14
        );
        ctx.stroke();
      });

      ctx.strokeStyle = c3;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(x + w * 0.69, y + h * 0.61, 34, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();

      ctx.fillStyle = c3;
      ctx.beginPath();
      ctx.roundRect(x + w * 0.3, y + h * 0.47, w * 0.4, h * 0.3, [10, 10, 56, 56]);
      ctx.fill();

      ctx.fillStyle = "#5c2614";
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + h * 0.48, w * 0.185, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fff8ee";
      [0.41, 0.49, 0.57].forEach((mx, i) => {
        ctx.beginPath();
        ctx.roundRect(x + w * mx - 12, y + h * 0.455 - (i % 2) * 5, 24, 18, 5);
        ctx.fill();
      });
      break;
    }

    case "chalet": {
      drawStars(ctx, x, y, w, h * 0.55, 48, c3);
      ctx.fillStyle = "#172542";
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.65);
      ctx.lineTo(x + w * 0.32, y + h * 0.32);
      ctx.lineTo(x + w * 0.65, y + h * 0.58);
      ctx.lineTo(x + w, y + h * 0.28);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#e8eff7";
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.72);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.64, x + w, y + h * 0.74);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();

      const houseGlow = ctx.createRadialGradient(x + w * 0.5, y + h * 0.68, 20, x + w * 0.5, y + h * 0.68, 160);
      houseGlow.addColorStop(0, "rgba(242,184,94,0.42)");
      houseGlow.addColorStop(1, "rgba(242,184,94,0)");
      ctx.fillStyle = houseGlow;
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = "#5c3824";
      ctx.fillRect(x + w * 0.33, y + h * 0.54, w * 0.34, h * 0.23);
      ctx.fillStyle = "#2b1c18";
      ctx.beginPath();
      ctx.moveTo(x + w * 0.27, y + h * 0.56);
      ctx.lineTo(x + w * 0.5, y + h * 0.38);
      ctx.lineTo(x + w * 0.73, y + h * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f4f8fc";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.27, y + h * 0.56);
      ctx.lineTo(x + w * 0.5, y + h * 0.38);
      ctx.lineTo(x + w * 0.73, y + h * 0.56);
      ctx.stroke();

      ctx.fillStyle = c2;
      ctx.shadowColor = c2;
      ctx.shadowBlur = 28;
      ctx.fillRect(x + w * 0.39, y + h * 0.6, 36, 40);
      ctx.fillRect(x + w * 0.53, y + h * 0.6, 36, 40);
      ctx.shadowBlur = 0;
      drawBokeh(ctx, x, y, w, h, "#ffffff", 10);
      break;
    }

    case "lanterns": {
      drawStars(ctx, x, y, w, h * 0.4, 24, c3);
      ctx.strokeStyle = "rgba(255, 224, 157, 0.38)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 10, y + h * 0.2);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.4, x + w + 10, y + h * 0.16);
      ctx.stroke();

      const orbs = [
        [0.18, 0.31, 24],
        [0.36, 0.38, 30],
        [0.54, 0.36, 26],
        [0.72, 0.3, 28],
        [0.86, 0.24, 20],
        [0.28, 0.64, 18],
        [0.64, 0.7, 22],
      ];
      orbs.forEach(([ox, oy, r]) => {
        const g = ctx.createRadialGradient(x + w * ox, y + h * oy, 4, x + w * ox, y + h * oy, r * 2.4);
        g.addColorStop(0, c3);
        g.addColorStop(0.45, c2);
        g.addColorStop(1, "rgba(240, 126, 110, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + w * ox, y + h * oy, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
      drawBokeh(ctx, x, y, w, h, "#ffe09d", 14);
      break;
    }

    case "aurora": {
      drawStars(ctx, x, y, w, h * 0.65, 58, "#e6fbff");
      const wave1 = ctx.createLinearGradient(x, y + h * 0.1, x + w, y + h * 0.58);
      wave1.addColorStop(0, "rgba(78, 227, 193, 0)");
      wave1.addColorStop(0.38, "rgba(78, 227, 193, 0.78)");
      wave1.addColorStop(0.72, "rgba(176, 137, 255, 0.65)");
      wave1.addColorStop(1, "rgba(176, 137, 255, 0)");
      ctx.fillStyle = wave1;
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.44);
      ctx.bezierCurveTo(x + w * 0.28, y + h * 0.1, x + w * 0.58, y + h * 0.62, x + w, y + h * 0.2);
      ctx.lineTo(x + w, y + h * 0.52);
      ctx.bezierCurveTo(x + w * 0.58, y + h * 0.82, x + w * 0.28, y + h * 0.34, x, y + h * 0.65);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#061324";
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.78);
      ctx.lineTo(x + w * 0.24, y + h * 0.68);
      ctx.lineTo(x + w * 0.52, y + h * 0.79);
      ctx.lineTo(x + w * 0.8, y + h * 0.66);
      ctx.lineTo(x + w, y + h * 0.78);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case "fireplace": {
      const fireGlow = ctx.createRadialGradient(x + w * 0.5, y + h * 0.74, 15, x + w * 0.5, y + h * 0.68, w * 0.72);
      fireGlow.addColorStop(0, "rgba(255, 214, 120, 0.92)");
      fireGlow.addColorStop(0.5, "rgba(234, 110, 48, 0.38)");
      fireGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fireGlow;
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = "#4d2318";
      ctx.fillRect(x + w * 0.16, y + h * 0.36, w * 0.68, 22);

      [0.3, 0.5, 0.7].forEach((sx, idx) => {
        ctx.fillStyle = idx === 1 ? "#2b6b42" : "#b8332a";
        ctx.beginPath();
        ctx.roundRect(x + w * sx - 16, y + h * 0.4, 32, 62, 12);
        ctx.fill();
        ctx.fillStyle = "#f7eee1";
        ctx.fillRect(x + w * sx - 18, y + h * 0.39, 36, 12);
      });

      ctx.fillStyle = "#ea8338";
      ctx.beginPath();
      ctx.moveTo(x + w * 0.36, y + h * 0.88);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.46, x + w * 0.64, y + h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c3;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.42, y + h * 0.88);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.6, x + w * 0.58, y + h * 0.88);
      ctx.closePath();
      ctx.fill();
      drawBokeh(ctx, x, y, w, h, "#ffd88a", 8);
      break;
    }

    case "ferris": {
      drawStars(ctx, x, y, w, h * 0.7, 42, c3);
      const cx = x + w * 0.5;
      const cy = y + h * 0.44;
      const r = w * 0.28;
      ctx.strokeStyle = c3;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 12; i += 1) {
        const ang = (i / 12) * Math.PI * 2;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        ctx.strokeStyle = "rgba(255, 231, 179, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? c2 : c3;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = c2;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.65, y + h * 0.92);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + r * 0.65, y + h * 0.92);
      ctx.stroke();
      drawBokeh(ctx, x, y, w, h, "#ffe7b3", 12);
      break;
    }

    case "fireworks":
    default: {
      drawStars(ctx, x, y, w, h * 0.75, 48, c3);
      const bursts = [
        [0.34, 0.34, 82, c2],
        [0.68, 0.28, 96, c3],
        [0.54, 0.54, 64, "#f29fb8"],
      ];
      bursts.forEach(([bx, by, rad, col]) => {
        const cx = x + w * bx;
        const cy = y + h * by;
        const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
        bg.addColorStop(0, "rgba(255,255,255,0.45)");
        bg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        for (let i = 0; i < 20; i += 1) {
          const ang = (i / 20) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * 10, cy + Math.sin(ang) * 10);
          ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
          ctx.stroke();
        }
      });
      break;
    }
  }

  // Soft cinematic inner vignette on every photo
  const vig = ctx.createRadialGradient(x + w / 2, y + h / 2, w * 0.32, x + w / 2, y + h / 2, w * 0.78);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.34)");
  ctx.fillStyle = vig;
  ctx.fillRect(x, y, w, h);

  ctx.restore();
}

const BASE_WIDTH = 512;
const BASE_HEIGHT = 620;
const TEX_WIDTH = 384;
const TEX_HEIGHT = 465;

const frontCanvasCache = new Map();
const backCanvasCache = new Map();

export function invalidateMemoryCache(memoryId) {
  if (!memoryId) return;
  const prefix = `${memoryId}:`;
  for (const key of Array.from(frontCanvasCache.keys())) {
    if (key.startsWith(prefix)) frontCanvasCache.delete(key);
  }
  for (const key of Array.from(backCanvasCache.keys())) {
    if (key.startsWith(prefix)) backCanvasCache.delete(key);
  }
}

export function createMemoryCanvas(memory, frameStyle = "gold") {
  const cacheKey = `${memory.id}:${frameStyle}`;
  if (frontCanvasCache.has(cacheKey)) {
    return frontCanvasCache.get(cacheKey);
  }

  const width = BASE_WIDTH;
  const height = BASE_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = TEX_WIDTH;
  canvas.height = TEX_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.scale(TEX_WIDTH / BASE_WIDTH, TEX_HEIGHT / BASE_HEIGHT);

  const style = FRAME_STYLES[frameStyle] || FRAME_STYLES.gold;

  // Frame gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, style.bg);
  bgGrad.addColorStop(1, style.bgAccent);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer metallic border
  ctx.strokeStyle = style.border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, width - 10, height - 10);

  // Subtle double hairline
  ctx.strokeStyle = style.innerBorder;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const imgX = 32;
  const imgY = 32;
  const imgW = width - 64;
  const imgH = 448;

  if (memory.img) {
    const imgRatio = memory.img.width / memory.img.height;
    const boxRatio = imgW / imgH;
    let sx = 0;
    let sy = 0;
    let sw = memory.img.width;
    let sh = memory.img.height;
    if (imgRatio > boxRatio) {
      sw = memory.img.height * boxRatio;
      sx = (memory.img.width - sw) / 2;
    } else {
      sh = memory.img.width / boxRatio;
      sy = (memory.img.height - sh) / 2;
    }
    ctx.drawImage(memory.img, sx, sy, sw, sh, imgX, imgY, imgW, imgH);
  } else {
    drawSceneArtwork(ctx, memory, imgX, imgY, imgW, imgH);
  }

  // Thin inner frame + ornate corners
  ctx.strokeStyle = style.innerBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(imgX, imgY, imgW, imgH);
  drawOrnateCorners(ctx, imgX + 8, imgY + 8, imgW - 16, imgH - 16, style.corner, 20);

  // Subtle tape strip at top center for Polaroid style
  if (frameStyle === "polaroid") {
    ctx.save();
    ctx.fillStyle = "rgba(222, 198, 152, 0.55)";
    ctx.translate(width / 2, 20);
    ctx.rotate(-0.04);
    ctx.fillRect(-54, -14, 108, 28);
    ctx.restore();
  }

  // Caption title
  ctx.fillStyle = style.titleColor;
  ctx.textAlign = "center";
  ctx.font = '600 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(truncateText(memory.title, 26), width / 2, imgY + imgH + 62);

  // Date subtitle
  if (memory.date) {
    ctx.fillStyle = style.dateColor;
    ctx.font = '400 18px "Be Vietnam Pro", sans-serif';
    ctx.fillText(memory.date, width / 2, imgY + imgH + 96);
  }

  if (frontCanvasCache.size > 64) {
    const firstKey = frontCanvasCache.keys().next().value;
    frontCanvasCache.delete(firstKey);
  }
  frontCanvasCache.set(cacheKey, canvas);
  return canvas;
}

export function createCardBackCanvas(memory, frameStyle = "gold") {
  const cacheKey = `${memory.id}:${frameStyle}`;
  if (backCanvasCache.has(cacheKey)) {
    return backCanvasCache.get(cacheKey);
  }

  const width = BASE_WIDTH;
  const height = BASE_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = TEX_WIDTH;
  canvas.height = TEX_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.scale(TEX_WIDTH / BASE_WIDTH, TEX_HEIGHT / BASE_HEIGHT);

  const style = FRAME_STYLES[frameStyle] || FRAME_STYLES.gold;

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, style.bgAccent);
  bgGrad.addColorStop(1, style.bg);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = style.border;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.strokeStyle = style.innerBorder;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  drawOrnateCorners(ctx, 40, 40, width - 80, height - 80, style.corner, 22);

  drawSnowflakeEmblem(ctx, width / 2, 165, 52, style.backStamp);

  ctx.fillStyle = style.dateColor;
  ctx.textAlign = "center";
  ctx.font = '500 18px "Be Vietnam Pro", sans-serif';
  ctx.fillText("Giáng Sinh An Lành", width / 2, 262);

  // Wrapped Vietnamese wish message (use Be Vietnam Pro for crisp Vietnamese diacritics)
  const wish = memory.wish || "Chúc bạn một mùa lễ hội ấm áp, an lành và tràn ngập niềm vui.";
  ctx.fillStyle = style.wishColor;
  ctx.font = '400 23px "Be Vietnam Pro", sans-serif';
  wrapText(ctx, wish, width / 2, 336, width - 116, 38);

  // Divider line + date footer
  ctx.strokeStyle = style.innerBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 70, 495);
  ctx.lineTo(width / 2 + 70, 495);
  ctx.stroke();

  ctx.fillStyle = style.dateColor;
  ctx.font = '400 17px "Be Vietnam Pro", sans-serif';
  ctx.fillText(memory.date || "24.12.2025", width / 2, 534);

  if (backCanvasCache.size > 64) {
    const firstKey = backCanvasCache.keys().next().value;
    backCanvasCache.delete(firstKey);
  }
  backCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let currentY = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, currentY);
}

function truncateText(str, max) {
  if (!str) return "";
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

function formatFileDate(ms) {
  const ts = typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? ms : Date.now();
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, "0")}.${String(now.getMonth() + 1).padStart(2, "0")}.${now.getFullYear()}`;
  }
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

function compressImageToDataUrl(img, maxDim = 960, quality = 0.86) {
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const longest = Math.max(srcW, srcH);
  const scale = longest > maxDim ? maxDim / longest : 1;
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, dstW, dstH);
  return canvas.toDataURL("image/jpeg", quality);
}

export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawImg = new Image();
      rawImg.onload = () => {
        const cleanTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 48) || "Kỷ niệm mới";
        const date = formatFileDate(file.lastModified);
        let imageDataUrl = reader.result;
        try {
          imageDataUrl = compressImageToDataUrl(rawImg, 960, 0.86);
        } catch {
          imageDataUrl = reader.result;
        }
        const img = new Image();
        img.onload = () => {
          resolve({
            id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: cleanTitle,
            date,
            wish: "Kỷ niệm đặc biệt được lưu giữ trên cây thông năm nay.",
            img,
            imageDataUrl,
            isUser: true,
          });
        };
        img.onerror = () => {
          resolve({
            id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: cleanTitle,
            date,
            wish: "Kỷ niệm đặc biệt được lưu giữ trên cây thông năm nay.",
            img: rawImg,
            imageDataUrl: typeof imageDataUrl === "string" ? imageDataUrl : undefined,
            isUser: true,
          });
        };
        img.src = imageDataUrl;
      };
      rawImg.onerror = () => reject(new Error(`Không thể đọc ảnh: ${file.name}`));
      rawImg.src = reader.result;
    };
    reader.onerror = () => reject(new Error(`Không thể mở tệp: ${file.name}`));
    reader.readAsDataURL(file);
  });
}
