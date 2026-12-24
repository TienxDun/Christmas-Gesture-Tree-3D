import test from "node:test";
import assert from "node:assert/strict";

import {
  MIN_SHOTS,
  MAX_SHOTS,
  SHOT_COUNT_OPTIONS,
  COUNTDOWN_OPTIONS,
  DEFAULT_COUNTDOWN_SEC,
  clampShotCount,
  clampCountdownSec,
  prefixSlots,
  autoFillSlots,
  resizeSlots,
  slotNumberForPhoto,
} from "../src/photobooth/slots.js";

const A = { id: "A" };
const B = { id: "B" };
const C = { id: "C" };
const D = { id: "D" };
const E = { id: "E" };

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

test("countdown options are 3, 5, 10 seconds and values snap to nearest option", () => {
  assert.deepEqual(COUNTDOWN_OPTIONS, [3, 5, 10]);
  assert.equal(DEFAULT_COUNTDOWN_SEC, 3);
  assert.equal(clampCountdownSec(3), 3);
  assert.equal(clampCountdownSec(5), 5);
  assert.equal(clampCountdownSec(10), 10);
  assert.equal(clampCountdownSec("5"), 5);
  assert.equal(clampCountdownSec(1), 3);
  assert.equal(clampCountdownSec(4), 3);
  assert.equal(clampCountdownSec(4.4), 5);
  assert.equal(clampCountdownSec(8), 10);
  assert.equal(clampCountdownSec(99), 10);
  assert.equal(clampCountdownSec(undefined), 3);
  assert.equal(clampCountdownSec("abc"), 3);
  assert.equal(clampCountdownSec(undefined, 5), 5);
  assert.equal(clampCountdownSec(undefined, 9), 3);
});

test("slotNumberForPhoto reports 1-based slot positions", () => {
  assert.equal(slotNumberForPhoto([A, B, C, D], C), 3);
  assert.equal(slotNumberForPhoto([A, B], D), 0);
});
