import test from "node:test";
import assert from "node:assert/strict";
import {
  NEBULA_LAYOUTS,
  MIN_SAFE_PHOTO_Y,
  fillParticleNebulaPositions,
  fillRibbonNebulaPositions,
  computeOrnamentNebulaPositions,
  computeGiftNebulaPositions,
  computePhotoNebulaTransforms,
} from "../src/nebulaLayouts.js";

function bbox(arr) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < arr.length; i += 3) {
    const x = arr[i], y = arr[i + 1], z = arr[i + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), "Coordinate must be finite");
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return {
    spanX: maxX - minX,
    spanY: maxY - minY,
    spanZ: maxZ - minZ,
    minX, maxX,
  };
}

test("All 5 nebula layouts generate valid, finite coordinates of exact length", () => {
  assert.equal(NEBULA_LAYOUTS.length, 5);

  const pBuf = new Float32Array(300 * 3);
  const rBuf = new Float32Array(80 * 3);

  for (const layout of NEBULA_LAYOUTS) {
    fillParticleNebulaPositions(layout.id, 300, pBuf);
    fillRibbonNebulaPositions(layout.id, 80, rBuf);
    bbox(pBuf);
    bbox(rBuf);

    const ornaments = computeOrnamentNebulaPositions(layout.id, 18);
    assert.equal(ornaments.length, 18);
    ornaments.forEach((p) => {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    });

    const gifts = computeGiftNebulaPositions(layout.id, 10);
    assert.equal(gifts.length, 10);

    const photos = computePhotoNebulaTransforms(layout.id, 8);
    assert.equal(photos.length, 8);
    photos.forEach((t) => {
      assert.ok(Number.isFinite(t.pos.x) && Number.isFinite(t.lookAt.x));
    });
  }
});

test("Nebula formations have distinct geometric silhouettes", () => {
  const helixBuf = new Float32Array(400 * 3);
  const saturnBuf = new Float32Array(400 * 3);
  const heartBuf = new Float32Array(400 * 3);

  fillParticleNebulaPositions("helix", 400, helixBuf);
  fillParticleNebulaPositions("saturn", 400, saturnBuf);
  fillParticleNebulaPositions("heart", 400, heartBuf);

  const hBox = bbox(helixBuf);
  const sBox = bbox(saturnBuf);
  const heartBox = bbox(heartBuf);

  assert.ok(hBox.spanY > sBox.spanY * 1.2, "Helix should be taller than Saturn");
  assert.ok(sBox.spanX > hBox.spanX * 1.4, "Saturn should be wider than Helix");
  assert.ok(Math.abs(Math.abs(heartBox.minX) - Math.abs(heartBox.maxX)) < 1.5, "Heart should be horizontally symmetric");
});

test("Sphere nebula keeps all photos inside a readable equatorial viewing band", () => {
  const maxSinLat = Math.sin((20 * Math.PI) / 180);
  for (const count of [8, 16]) {
    const photos = computePhotoNebulaTransforms("sphere", count);
    assert.equal(photos.length, count);
    for (const { pos } of photos) {
      const dy = pos.y - 0.5;
      const dist = Math.hypot(pos.x, dy, pos.z);
      assert.ok(Math.abs(dist - 4.95) < 0.01, `Photo must sit on sphere surface (got r=${dist})`);
      assert.ok(
        Math.abs(dy) / dist <= maxSinLat,
        `Photo must stay near equator instead of poles (got |sin(lat)|=${Math.abs(dy) / dist})`
      );
    }
  }
});

test("All 5 nebula layouts keep every photo safely above the frozen lake and inside viewport height", () => {
  for (const layout of NEBULA_LAYOUTS) {
    for (const count of [1, 2, 4, 8, 16]) {
      const photos = computePhotoNebulaTransforms(layout.id, count);
      assert.equal(photos.length, count);
      for (const { pos } of photos) {
        assert.ok(
          pos.y >= MIN_SAFE_PHOTO_Y,
          `${layout.id} (count=${count}) photo clipped too low at y=${pos.y}`
        );
        assert.ok(
          pos.y <= 4.8,
          `${layout.id} (count=${count}) photo too high at y=${pos.y}`
        );
      }
    }
  }
});

test("All 5 nebula layouts prevent overlapping photos and heart spaces adjacent photos evenly", () => {
  const minRequired = 1.65;
  for (const layout of NEBULA_LAYOUTS) {
    const photos = computePhotoNebulaTransforms(layout.id, 8);
    let minPair = Infinity;
    for (let i = 0; i < photos.length; i += 1) {
      for (let j = i + 1; j < photos.length; j += 1) {
        const a = photos[i].pos;
        const b = photos[j].pos;
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (d < minPair) minPair = d;
      }
    }
    assert.ok(
      minPair >= minRequired,
      `${layout.id} has overlapping photos (min pairwise dist=${minPair.toFixed(2)} < ${minRequired})`
    );
  }

  // Heart contour: adjacent arc distances must be uniform and left-right symmetric
  const heart = computePhotoNebulaTransforms("heart", 8);
  const segDists = heart.map((cur, i) => {
    const next = heart[(i + 1) % heart.length].pos;
    return Math.hypot(cur.pos.x - next.x, cur.pos.y - next.y);
  });
  const minSeg = Math.min(...segDists);
  const maxSeg = Math.max(...segDists);
  assert.ok(
    maxSeg / minSeg < 1.35,
    `Heart photos should be evenly spaced (minSeg=${minSeg.toFixed(2)}, maxSeg=${maxSeg.toFixed(2)})`
  );
  // Mirror symmetry for phase=0 arc-length heart: photo i mirrors with (count - i) % count across x = 0
  assert.ok(Math.abs(heart[0].pos.x) < 0.05, "Top notch photo should sit on center axis x = 0");
  for (let i = 1; i < heart.length / 2; i += 1) {
    const a = heart[i].pos;
    const b = heart[heart.length - i].pos;
    assert.ok(Math.abs(a.x + b.x) < 0.08, `Heart x symmetry broken for pair ${i}`);
    assert.ok(Math.abs(a.y - b.y) < 0.08, `Heart y symmetry broken for pair ${i}`);
  }
});
