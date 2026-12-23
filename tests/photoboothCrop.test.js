import test from "node:test";
import assert from "node:assert/strict";

import { detectContentRect } from "../src/photobooth/crop.js";

function makeFrame(width, height, fill) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = fill(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

test("detectContentRect keeps the full frame when there are no black bars", () => {
  const frame = makeFrame(16, 12, (x, y) => [40 + x * 10, 90, 60 + y * 10]);
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 16, h: 12 });
});

test("detectContentRect trims pillarbox black columns (portrait video in wide frame)", () => {
  const frame = makeFrame(20, 12, (x) => (x < 5 || x > 14 ? [0, 0, 0] : [180, 140, 120]));
  assert.deepEqual(detectContentRect(frame), { x: 5, y: 0, w: 10, h: 12 });
});

test("detectContentRect trims letterbox black rows", () => {
  const frame = makeFrame(16, 20, (x, y) => (y < 4 || y > 15 ? [0, 0, 0] : [120, 90, 200]));
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 4, w: 16, h: 12 });
});

test("detectContentRect trims both axes at once", () => {
  const frame = makeFrame(20, 20, (x, y) => (x < 4 || x > 15 || y < 5 || y > 14 ? [2, 2, 2] : [220, 220, 220]));
  assert.deepEqual(detectContentRect(frame), { x: 4, y: 5, w: 12, h: 10 });
});

test("detectContentRect keeps dark-but-visible pixels above the threshold", () => {
  const frame = makeFrame(16, 12, (x) => (x < 3 ? [40, 40, 40] : [150, 150, 150]));
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 16, h: 12 });
});

test("detectContentRect falls back to full frame when everything is black", () => {
  const frame = makeFrame(16, 12, () => [0, 0, 0]);
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 16, h: 12 });
});

test("detectContentRect ignores implausibly small content regions", () => {
  const frame = makeFrame(20, 20, (x, y) => (x === 10 && y === 10 ? [255, 255, 255] : [0, 0, 0]));
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 20, h: 20 });
});

test("detectContentRect does not trim a lone dark edge from the scene", () => {
  const frame = makeFrame(20, 12, (x) => (x < 5 ? [0, 0, 0] : [160, 120, 90]));
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 20, h: 12 });
});

test("detectContentRect does not trim lopsided dark columns", () => {
  const frame = makeFrame(20, 12, (x) => (x < 5 || x > 17 ? [0, 0, 0] : [160, 120, 90]));
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 20, h: 12 });
});

test("detectContentRect ignores thin dark borders below the bar threshold", () => {
  const frame = makeFrame(20, 12, (x) => (x === 0 || x === 19 ? [0, 0, 0] : [160, 120, 90]));
  assert.deepEqual(detectContentRect(frame), { x: 0, y: 0, w: 20, h: 12 });
});
