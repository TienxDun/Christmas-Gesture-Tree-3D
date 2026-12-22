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
