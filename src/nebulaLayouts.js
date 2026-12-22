// Pure 3D Nebula Orbit Formation generators (zero DOM dependencies)

export const MIN_SAFE_PHOTO_Y = -2.35;

export const NEBULA_LAYOUTS = [
  { id: "sphere", label: "Quả cầu", icon: "🌐" },
  { id: "galaxy", label: "Thiên hà", icon: "🌌" },
  { id: "saturn", label: "Sao Thổ", icon: "🪐" },
  { id: "heart", label: "Trái tim", icon: "💖" },
  { id: "helix", label: "Xoắn kép", icon: "🧬" },
];

// Deterministic PRNG so layouts stay crisp & repeatable across reloads/tests
function seededRand(seed) {
  let s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const SATURN_TILT = 0.38; // ~22° tilt around Z
const COS_SAT = Math.cos(SATURN_TILT);
const SIN_SAT = Math.sin(SATURN_TILT);

function tiltSaturn(x, y, z) {
  return {
    x: x * COS_SAT - y * SIN_SAT,
    y: x * SIN_SAT + y * COS_SAT + 0.4,
    z,
  };
}

function heartPoint(t, scale = 0.28) {
  const sinT = Math.sin(t);
  const x = 16 * sinT * sinT * sinT * scale;
  const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale + 1.55;
  return { x, y };
}

// Arc-length parameterization keeps photos evenly spaced along the heart contour
// instead of bunching up at the top notch (t≈0) and bottom tip (t≈π) where speed approaches zero.
function sampleHeartByArcLength(count, scale = 0.268, samples = 256) {
  if (count <= 0) return [];
  const pts = [];
  const cumLen = [0];
  let prev = heartPoint(0, scale);
  pts.push(prev);

  for (let s = 1; s <= samples; s += 1) {
    const t = (s / samples) * Math.PI * 2;
    const p = heartPoint(t, scale);
    pts.push(p);
    cumLen.push(cumLen[s - 1] + Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }

  const totalLen = cumLen[samples];
  const out = [];
  let seg = 0;

  for (let i = 0; i < count; i += 1) {
    const target = (i / count) * totalLen;
    while (seg < samples - 1 && cumLen[seg + 1] < target) {
      seg += 1;
    }
    const segLen = Math.max(1e-6, cumLen[seg + 1] - cumLen[seg]);
    const frac = (target - cumLen[seg]) / segLen;
    const a = pts[seg];
    const b = pts[seg + 1];
    out.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
    });
  }
  return out;
}

function fibonacciSpherePoint(i, total, radius) {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (i / Math.max(1, total - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = goldenAngle * i;
  return {
    x: Math.cos(theta) * r * radius,
    y: y * radius + 0.5,
    z: Math.sin(theta) * r * radius,
  };
}

export function fillParticleNebulaPositions(layoutId, count, out) {
  for (let i = 0; i < count; i += 1) {
    const r1 = seededRand(i * 3 + 1);
    const r2 = seededRand(i * 3 + 2);
    const r3 = seededRand(i * 3 + 3);
    let x = 0;
    let y = 0;
    let z = 0;

    switch (layoutId) {
      case "saturn": {
        if (i < count * 0.28) {
          // Dense glowing planet core
          const p = fibonacciSpherePoint(i, Math.floor(count * 0.28), 2.1 * (0.72 + 0.28 * Math.cbrt(r1)));
          x = p.x;
          y = p.y;
          z = p.z;
        } else {
          // Tilted dual concentric rings (Cassini gap between 4.4 and 4.8)
          const isOuter = r1 > 0.48;
          const ringR = isOuter ? 4.85 + r2 * 2.25 : 3.1 + r2 * 1.3;
          const a = r3 * Math.PI * 2;
          const pt = tiltSaturn(Math.cos(a) * ringR, (r1 - 0.5) * 0.28, Math.sin(a) * ringR);
          x = pt.x;
          y = pt.y;
          z = pt.z;
        }
        break;
      }

      case "heart": {
        const t = r1 * Math.PI * 2;
        const fill = 0.28 + 0.72 * Math.pow(r2, 0.42); // denser near outer glowing heart edge
        const hp = heartPoint(t, 0.3 * fill);
        const depth = (1 - Math.abs(hp.x) / 5.2) * 1.9 + 0.3;
        x = hp.x;
        y = hp.y;
        z = (r3 - 0.5) * 2.0 * depth * Math.sqrt(fill);
        break;
      }

      case "helix": {
        const strand = i % 2;
        const t = i / Math.max(1, count - 1);
        const turns = 3.2;
        const angle = t * Math.PI * 2 * turns + strand * Math.PI;
        const radius = 2.6 + (r1 - 0.5) * 0.9;
        // Include occasional horizontal rung bridge particles between twin strands
        const isRung = i % 11 === 0;
        if (isRung) {
          const bridge = (r2 - 0.5) * 2;
          x = Math.cos(angle) * 2.6 * bridge;
          z = Math.sin(angle) * 2.6 * bridge;
        } else {
          x = Math.cos(angle) * radius;
          z = Math.sin(angle) * radius;
        }
        y = (t - 0.5) * 8.6 + 0.55 + (r3 - 0.5) * 0.22;
        break;
      }

      case "sphere": {
        const p = fibonacciSpherePoint(i, count, 4.35 + (r1 - 0.5) * 1.15);
        x = p.x;
        y = p.y;
        z = p.z;
        break;
      }

      case "galaxy":
      default: {
        const arm = i % 3;
        const nr = 3.2 + Math.pow(r1, 0.72) * 7.2;
        const na = (arm / 3) * Math.PI * 2 + nr * 0.48 + (r2 - 0.5) * 0.65;
        x = Math.cos(na) * nr;
        y = (r3 - 0.5) * (4.6 - Math.min(2.8, nr * 0.25)) + 0.4;
        z = Math.sin(na) * nr;
        break;
      }
    }

    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
}

export function fillRibbonNebulaPositions(layoutId, count, out) {
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    let x = 0;
    let y = 0;
    let z = 0;

    switch (layoutId) {
      case "saturn": {
        const a = t * Math.PI * 4;
        const ringR = i % 2 === 0 ? 4.6 : 6.6;
        const pt = tiltSaturn(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
        x = pt.x;
        y = pt.y;
        z = pt.z;
        break;
      }
      case "heart": {
        const hp = heartPoint(t * Math.PI * 2, 0.315);
        x = hp.x;
        y = hp.y;
        z = Math.sin(t * Math.PI * 8) * 0.45;
        break;
      }
      case "helix": {
        const strand = i % 2;
        const a = t * Math.PI * 2 * 3.2 + strand * Math.PI;
        x = Math.cos(a) * 2.95;
        y = (t - 0.5) * 8.6 + 0.55;
        z = Math.sin(a) * 2.95;
        break;
      }
      case "sphere": {
        const a = t * Math.PI * 2;
        const ring = i % 3;
        const r = 4.95;
        if (ring === 0) {
          x = Math.cos(a) * r;
          y = 0.5;
          z = Math.sin(a) * r;
        } else if (ring === 1) {
          x = Math.cos(a) * r;
          y = Math.sin(a) * r + 0.5;
          z = 0;
        } else {
          x = 0;
          y = Math.sin(a) * r + 0.5;
          z = Math.cos(a) * r;
        }
        break;
      }
      case "galaxy":
      default: {
        const na = t * Math.PI * 4.0;
        const nr = 5.8 + Math.sin(t * Math.PI * 6) * 0.9;
        x = Math.cos(na) * nr;
        y = (t - 0.5) * 3.8 + 0.4;
        z = Math.sin(na) * nr;
        break;
      }
    }

    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
}

export function computeOrnamentNebulaPositions(layoutId, count) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count);
    const r1 = seededRand(i * 7 + 5);
    switch (layoutId) {
      case "saturn": {
        const a = t * Math.PI * 2 * 2;
        const rad = i % 2 === 0 ? 3.9 + r1 * 0.5 : 5.7 + r1 * 0.8;
        out.push(tiltSaturn(Math.cos(a) * rad, (r1 - 0.5) * 0.35, Math.sin(a) * rad));
        break;
      }
      case "heart": {
        const hp = heartPoint(t * Math.PI * 2, 0.33);
        out.push({ x: hp.x, y: hp.y, z: (r1 - 0.5) * 1.4 });
        break;
      }
      case "helix": {
        const strand = i % 2;
        const a = t * Math.PI * 2 * 3.2 + strand * Math.PI;
        out.push({ x: Math.cos(a) * 3.25, y: (t - 0.5) * 8.2 + 0.55, z: Math.sin(a) * 3.25 });
        break;
      }
      case "sphere": {
        out.push(fibonacciSpherePoint(i, count, 4.95));
        break;
      }
      case "galaxy":
      default: {
        const nr = 4.6 + r1 * 4.2;
        const na = t * Math.PI * 2 * 3;
        out.push({ x: Math.cos(na) * nr, y: (seededRand(i + 99) - 0.5) * 5.8 + 0.3, z: Math.sin(na) * nr });
        break;
      }
    }
  }
  return out;
}

export function computeGiftNebulaPositions(layoutId, count) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const a = (i / Math.max(1, count)) * Math.PI * 2;
    switch (layoutId) {
      case "saturn": {
        out.push(tiltSaturn(Math.cos(a) * 6.5, -0.4 + (i % 2) * 0.8, Math.sin(a) * 6.5));
        break;
      }
      case "heart": {
        const hp = heartPoint(a, 0.36);
        out.push({ x: hp.x, y: hp.y, z: -1.6 + (i % 2) * 0.8 });
        break;
      }
      case "helix": {
        const strand = i % 2;
        const t = (i + 0.5) / Math.max(1, count);
        const ha = t * Math.PI * 2 * 2.5 + strand * Math.PI;
        out.push({ x: Math.cos(ha) * 4.4, y: (t - 0.5) * 7.2 + 0.4, z: Math.sin(ha) * 4.4 });
        break;
      }
      case "sphere": {
        out.push(fibonacciSpherePoint(i, count, 6.0));
        break;
      }
      case "galaxy":
      default: {
        const nebR = 5.4 + (i % 3) * 1.1;
        out.push({ x: Math.cos(a) * nebR, y: -2.4 + (i % 4) * 0.9, z: Math.sin(a) * nebR });
        break;
      }
    }
  }
  return out;
}

export function computePhotoNebulaTransforms(layoutId, count) {
  const out = [];
  const heartSamples = layoutId === "heart" ? sampleHeartByArcLength(count, 0.268) : null;
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count);
    const a = t * Math.PI * 2;
    switch (layoutId) {
      case "saturn": {
        const rad = 5.45;
        const pos = tiltSaturn(Math.cos(a) * rad, 0.15, Math.sin(a) * rad);
        const lookAt = tiltSaturn(Math.cos(a) * (rad + 3), 0.15, Math.sin(a) * (rad + 3));
        out.push({ pos, lookAt });
        break;
      }
      case "heart": {
        const hp = heartSamples[i];
        const z = 0.8 + (i % 2 === 0 ? 0.22 : -0.22);
        const y = Math.max(MIN_SAFE_PHOTO_Y, hp.y);
        const pos = { x: hp.x, y, z };
        // Face forward cleanly so the whole photo-heart reads symmetrically like a gallery wall
        out.push({ pos, lookAt: { x: hp.x, y, z: z + 5 } });
        break;
      }
      case "helix": {
        const tt = count === 1 ? 0.5 : i / (count - 1);
        const strand = i % 2;
        const ha = tt * Math.PI * 2 * 2.2 + strand * Math.PI;
        const rad = 3.85;
        const y = (tt - 0.5) * 5.6 + 0.85;
        const pos = { x: Math.cos(ha) * rad, y, z: Math.sin(ha) * rad };
        out.push({ pos, lookAt: { x: Math.cos(ha) * (rad + 3), y, z: Math.sin(ha) * (rad + 3) } });
        break;
      }
      case "sphere": {
        // Keep all photos in a readable equatorial viewing band (±14° latitude) on the sphere surface
        const sphereR = 4.95;
        const lat = count <= 1 ? 0 : (i % 2 === 0 ? 1 : -1) * 0.24;
        const cosLat = Math.cos(lat);
        const sinLat = Math.sin(lat);
        const pos = {
          x: Math.cos(a) * cosLat * sphereR,
          y: sinLat * sphereR + 0.5,
          z: Math.sin(a) * cosLat * sphereR,
        };
        // Face radially outward along the equator with only a gentle vertical tilt so photos stay upright & readable
        out.push({
          pos,
          lookAt: {
            x: pos.x * 1.8,
            y: pos.y + (pos.y - 0.5) * 0.25,
            z: pos.z * 1.8,
          },
        });
        break;
      }
      case "galaxy":
      default: {
        const nr = Math.max(4.9, count * 0.46);
        const ny = Math.sin(a * 2) * 0.68 + 0.35;
        const pos = { x: Math.cos(a) * nr, y: ny, z: Math.sin(a) * nr };
        out.push({ pos, lookAt: { x: Math.cos(a) * (nr + 3), y: ny, z: Math.sin(a) * (nr + 3) } });
        break;
      }
    }
    const entry = out[out.length - 1];
    if (entry.pos.y < MIN_SAFE_PHOTO_Y) {
      const lift = MIN_SAFE_PHOTO_Y - entry.pos.y;
      entry.pos.y = MIN_SAFE_PHOTO_Y;
      entry.lookAt.y += lift;
    }
  }
  return out;
}
