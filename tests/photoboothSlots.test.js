import test from "node:test";
import assert from "node:assert/strict";

import {
  MIN_SHOTS,
  MAX_SHOTS,
  SHOT_COUNT_OPTIONS,
  clampShotCount,
  prefixSlots,
  autoFillSlots,
  resizeSlots,
  placePhoto,
  swapSlots,
  slotNumberForPhoto,
} from "../src/photobooth/slots.js";

const A = { id: "A" };
const B = { id: "B" };
const C = { id: "C" };
const D = { id: "D" };
const E = { id: "E" };
const F = { id: "F" };

test("shot count options cover 4 to 10 in even steps and clamp out-of-range values", () => {
  assert.equal(MIN_SHOTS, 4);
  assert.equal(MAX_SHOTS, 10);
  assert.deepEqual(SHOT_COUNT_OPTIONS, [4, 6, 8, 10]);
  assert.equal(clampShotCount(1), 4);
  assert.equal(clampShotCount(99), 10);
  assert.equal(clampShotCount("7"), 8);
  assert.equal(clampShotCount(5), 6);
  assert.equal(clampShotCount(6.4), 6);
  assert.equal(clampShotCount("abc"), 4);
  assert.equal(clampShotCount(undefined, 7), 8);
  assert.equal(clampShotCount(undefined, 5), 6);
});

test("prefixSlots fills only the leading photos and keeps empty slots", () => {
  const slots = prefixSlots(4, [A, B]);
  assert.deepEqual(slots, [A, B, null, null]);
  assert.deepEqual(prefixSlots(1, []), [null]);
});

test("autoFillSlots takes the first photos in order and cycles when short", () => {
  assert.deepEqual(autoFillSlots(4, [A, B, C, D, E]), [A, B, C, D]);
  assert.deepEqual(autoFillSlots(4, [A, B]), [A, B, A, B]);
  assert.deepEqual(autoFillSlots(1, [A, B]), [A]);
  assert.deepEqual(autoFillSlots(4, []), [null, null, null, null]);
});

test("resizeSlots keeps existing assignments and fills new slots from the pool", () => {
  const grown = resizeSlots([A], 4, [A, B, C, D], { fill: true });
  assert.deepEqual(grown, [A, B, C, D]);

  const shrunk = resizeSlots([A, B, C, D], 1, [A, B, C, D], { fill: true });
  assert.deepEqual(shrunk, [A]);

  const noFill = resizeSlots([A], 4, [A, B, C, D]);
  assert.deepEqual(noFill, [A, null, null, null]);

  const duplicatePool = resizeSlots([A, B], 4, [A, B], { fill: true });
  assert.deepEqual(duplicatePool, [A, B, A, B]);
});

test("placePhoto overwrites the target slot without swapping an already-framed photo", () => {
  const start = [A, B, C, D];
  const res = placePhoto(start, 0, C);
  assert.deepEqual(res.slots, [C, B, C, D]);
  assert.equal(res.nextSlot, 1);
  assert.deepEqual(start, [A, B, C, D], "original slots untouched");
});

test("swapSlots exchanges two slots and ignores invalid indexes", () => {
  const start = [A, B, null, D];
  assert.deepEqual(swapSlots(start, 0, 2), [null, B, A, D]);
  assert.deepEqual(swapSlots(start, 0, 3), [D, B, null, A]);
  assert.deepEqual(swapSlots(start, 1, 1), start);
  assert.deepEqual(swapSlots(start, 0, 9), start);
  assert.deepEqual(swapSlots(start, -1, 2), start);
  assert.deepEqual(start, [A, B, null, D], "original slots untouched");
});

test("placePhoto fills with an unused photo and advances the selected slot", () => {
  const start = [A, B, C, D];
  const res = placePhoto(start, 2, F);
  assert.deepEqual(res.slots, [A, B, F, D]);
  assert.equal(res.nextSlot, 3);

  const wrap = placePhoto(start, 3, E);
  assert.deepEqual(wrap.slots, [A, B, C, E]);
  assert.equal(wrap.nextSlot, 0);

  const single = placePhoto([A], 0, B);
  assert.deepEqual(single.slots, [B]);
  assert.equal(single.nextSlot, 0);
});

test("slotNumberForPhoto reports 1-based slot positions", () => {
  assert.equal(slotNumberForPhoto([A, B, C, D], C), 3);
  assert.equal(slotNumberForPhoto([A, B], D), 0);
});
