import test from "node:test";
import assert from "node:assert/strict";
import { PHONE_PORTRAIT_MAX_WIDTH, shouldShowPortraitGuard } from "../src/orientationGuard.js";

test("shouldShowPortraitGuard returns true for phone in portrait orientation", () => {
  assert.equal(
    shouldShowPortraitGuard({
      width: 390,
      height: 844,
      coarsePointer: true,
      anyCoarsePointer: true,
      noHover: true,
      maxTouchPoints: 5,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile",
    }),
    true
  );

  assert.equal(
    shouldShowPortraitGuard({
      width: 412,
      height: 915,
      coarsePointer: false,
      anyCoarsePointer: false,
      noHover: false,
      maxTouchPoints: 0,
      userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36",
    }),
    true
  );

  assert.equal(
    shouldShowPortraitGuard({
      width: PHONE_PORTRAIT_MAX_WIDTH,
      height: 900,
      coarsePointer: false,
      anyCoarsePointer: true,
      noHover: true,
      maxTouchPoints: 5,
      userAgent: "",
    }),
    true
  );
});

test("shouldShowPortraitGuard returns false for phone in landscape orientation", () => {
  assert.equal(
    shouldShowPortraitGuard({
      width: 844,
      height: 390,
      coarsePointer: true,
      anyCoarsePointer: true,
      noHover: true,
      maxTouchPoints: 5,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile",
    }),
    false
  );
});

test("shouldShowPortraitGuard returns false for narrow desktop window", () => {
  assert.equal(
    shouldShowPortraitGuard({
      width: 420,
      height: 800,
      coarsePointer: false,
      anyCoarsePointer: false,
      noHover: false,
      maxTouchPoints: 0,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36",
    }),
    false
  );
});

test("shouldShowPortraitGuard returns false for desktop landscape", () => {
  assert.equal(
    shouldShowPortraitGuard({
      width: 1440,
      height: 900,
      coarsePointer: false,
      anyCoarsePointer: false,
      noHover: false,
      maxTouchPoints: 0,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36",
    }),
    false
  );
});

test("shouldShowPortraitGuard returns false for tablet/iPad in portrait orientation", () => {
  assert.equal(
    shouldShowPortraitGuard({
      width: 768,
      height: 1024,
      coarsePointer: true,
      anyCoarsePointer: true,
      noHover: true,
      maxTouchPoints: 5,
      userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/605.1.15",
    }),
    false
  );
});

test("shouldShowPortraitGuard returns false for square viewport and invalid dimensions", () => {
  assert.equal(
    shouldShowPortraitGuard({
      width: 400,
      height: 400,
      coarsePointer: true,
      anyCoarsePointer: true,
      noHover: true,
      maxTouchPoints: 5,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile",
    }),
    false
  );

  assert.equal(
    shouldShowPortraitGuard({
      width: 0,
      height: 0,
      coarsePointer: true,
      userAgent: "iPhone",
    }),
    false
  );

  assert.equal(
    shouldShowPortraitGuard({
      width: -390,
      height: 844,
      coarsePointer: true,
      userAgent: "iPhone",
    }),
    false
  );
});
