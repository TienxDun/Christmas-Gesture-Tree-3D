import test from "node:test";
import assert from "node:assert/strict";
import {
  computeHandSize,
  analyzeHandPose,
  computeSteering,
  computeDepthZoom,
  computePalmFacing,
  evaluatePalmFlip,
} from "../src/gestureMath.js";

function makeBaseHand() {
  return Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
}

function buildPose(pose, scale = 1, cx = 0.5, cy = 0.7) {
  const lm = makeBaseHand();
  const s = (dx, dy) => ({ x: cx + dx * scale, y: cy + dy * scale, z: 0 });

  // Wrist & knuckles
  lm[0] = s(0, 0);
  lm[5] = s(-0.08, -0.14);
  lm[9] = s(-0.02, -0.15);
  lm[13] = s(0.04, -0.14);
  lm[17] = s(0.09, -0.12);

  // Thumb base
  lm[1] = s(-0.06, -0.04);
  lm[2] = s(-0.11, -0.08);
  lm[3] = s(-0.15, -0.12);

  if (pose === "open") {
    lm[4] = s(-0.21, -0.15); // wide open thumb
    // 4 straight extended fingers
    lm[6] = s(-0.09, -0.22); lm[7] = s(-0.1, -0.28); lm[8] = s(-0.1, -0.34);
    lm[10] = s(-0.02, -0.24); lm[11] = s(-0.02, -0.31); lm[12] = s(-0.02, -0.37);
    lm[14] = s(0.05, -0.22); lm[15] = s(0.05, -0.28); lm[16] = s(0.05, -0.34);
    lm[18] = s(0.11, -0.19); lm[19] = s(0.12, -0.24); lm[20] = s(0.12, -0.29);
  } else if (pose === "pinch") {
    // Thumb tip & index tip touching, other 3 fingers clearly extended
    lm[4] = s(-0.11, -0.21);
    lm[6] = s(-0.09, -0.19); lm[7] = s(-0.1, -0.21); lm[8] = s(-0.105, -0.22);
    lm[10] = s(-0.02, -0.24); lm[11] = s(-0.02, -0.31); lm[12] = s(-0.02, -0.37);
    lm[14] = s(0.05, -0.22); lm[15] = s(0.05, -0.28); lm[16] = s(0.05, -0.34);
    lm[18] = s(0.11, -0.19); lm[19] = s(0.12, -0.24); lm[20] = s(0.12, -0.29);
  } else if (pose === "fist") {
    // All 4 fingers curled tightly, thumb tucked right beside curled index
    lm[4] = s(-0.07, -0.13);
    lm[6] = s(-0.08, -0.17); lm[7] = s(-0.08, -0.14); lm[8] = s(-0.08, -0.115);
    lm[10] = s(-0.02, -0.18); lm[11] = s(-0.02, -0.14); lm[12] = s(-0.02, -0.11);
    lm[14] = s(0.04, -0.17); lm[15] = s(0.04, -0.13); lm[16] = s(0.04, -0.1);
    lm[18] = s(0.09, -0.15); lm[19] = s(0.09, -0.12); lm[20] = s(0.09, -0.095);
  } else if (pose === "vheart") {
    // Thumb and index extended wide apart into a V, middle/ring/pinky curled tightly
    lm[4] = s(-0.22, -0.17);
    lm[6] = s(-0.07, -0.22); lm[7] = s(-0.06, -0.28); lm[8] = s(-0.04, -0.35);
    lm[10] = s(-0.02, -0.18); lm[11] = s(-0.02, -0.14); lm[12] = s(-0.02, -0.11);
    lm[14] = s(0.04, -0.17); lm[15] = s(0.04, -0.13); lm[16] = s(0.04, -0.1);
    lm[18] = s(0.09, -0.15); lm[19] = s(0.09, -0.12); lm[20] = s(0.09, -0.095);
  } else if (pose === "peace") {
    lm[4] = s(-0.02, -0.11);
    lm[6] = s(-0.09, -0.22); lm[7] = s(-0.1, -0.28); lm[8] = s(-0.11, -0.34);
    lm[10] = s(-0.02, -0.24); lm[11] = s(-0.01, -0.31); lm[12] = s(0.0, -0.37);
    lm[14] = s(0.04, -0.17); lm[15] = s(0.04, -0.13); lm[16] = s(0.04, -0.1);
    lm[18] = s(0.09, -0.15); lm[19] = s(0.09, -0.12); lm[20] = s(0.09, -0.095);
  } else if (pose === "shaka") {
    lm[4] = s(-0.21, -0.15); // wide straight thumb
    lm[6] = s(-0.08, -0.17); lm[7] = s(-0.08, -0.14); lm[8] = s(-0.08, -0.115);
    lm[10] = s(-0.02, -0.18); lm[11] = s(-0.02, -0.14); lm[12] = s(-0.02, -0.11);
    lm[14] = s(0.04, -0.17); lm[15] = s(0.04, -0.13); lm[16] = s(0.04, -0.1);
    lm[18] = s(0.11, -0.19); lm[19] = s(0.12, -0.24); lm[20] = s(0.12, -0.29);
  } else if (pose === "thumbsUp") {
    lm[2] = s(-0.08, -0.11);
    lm[3] = s(-0.1, -0.17);
    lm[4] = s(-0.11, -0.24);
    lm[6] = s(-0.08, -0.17); lm[7] = s(-0.08, -0.14); lm[8] = s(-0.08, -0.115);
    lm[10] = s(-0.02, -0.18); lm[11] = s(-0.02, -0.14); lm[12] = s(-0.02, -0.11);
    lm[14] = s(0.04, -0.17); lm[15] = s(0.04, -0.13); lm[16] = s(0.04, -0.1);
    lm[18] = s(0.09, -0.15); lm[19] = s(0.09, -0.12); lm[20] = s(0.09, -0.095);
  } else if (pose === "rock") {
    lm[4] = s(-0.02, -0.11);
    lm[6] = s(-0.09, -0.22); lm[7] = s(-0.1, -0.28); lm[8] = s(-0.1, -0.34);
    lm[10] = s(-0.02, -0.18); lm[11] = s(-0.02, -0.14); lm[12] = s(-0.02, -0.11);
    lm[14] = s(0.04, -0.17); lm[15] = s(0.04, -0.13); lm[16] = s(0.04, -0.1);
    lm[18] = s(0.11, -0.19); lm[19] = s(0.12, -0.24); lm[20] = s(0.12, -0.29);
  }
  return lm;
}

test("Scale-invariant pinch detects accurately both far and close to camera", () => {
  const farHand = buildPose("pinch", 0.55); // handSize ~0.09
  const closeHand = buildPose("pinch", 2.1); // handSize ~0.35

  assert.ok(computeHandSize(farHand) < 0.12);
  assert.ok(computeHandSize(closeHand) > 0.3);

  const farPose = analyzeHandPose(farHand);
  const closePose = analyzeHandPose(closeHand);

  assert.equal(farPose.isPinchPose(false), true);
  assert.equal(closePose.isPinchPose(false), true);
  assert.equal(farPose.isOpenPalmPose, false);
  assert.equal(farPose.isClosedFistPose, false);
});

test("Closed fist with thumb near index does NOT trigger pinch", () => {
  const fist = buildPose("fist", 1.1);
  const pose = analyzeHandPose(fist);

  assert.equal(pose.isClosedFistPose, true);
  assert.equal(pose.otherExtendedCount, 0);
  assert.equal(pose.isPinchPose(false), false, "Fist must never falsely trigger pinch");
  assert.equal(pose.isOpenPalmPose, false);
});

test("Open palm requires 4 extended fingers and open thumb", () => {
  const open = buildPose("open", 1.0);
  const pose = analyzeHandPose(open);

  assert.equal(pose.extendedCount, 4);
  assert.equal(pose.thumbOpen, true);
  assert.equal(pose.isOpenPalmPose, true);
  assert.equal(pose.isPinchPose(false), false);
  assert.equal(pose.isClosedFistPose, false);
});

test("2D center-origin steering provides circular deadzone, directional rotate/tilt, and locking", () => {
  const center = computeSteering(0.5, 0.5, false);
  assert.equal(center.vx, 0);
  assert.equal(center.direction, "center");
  assert.equal(center.targetTilt, 0.06);
  assert.equal(center.inCenterActionZone, true);

  const nearCenter = computeSteering(0.54, 0.47, false);
  assert.equal(nearCenter.vx, 0);
  assert.equal(nearCenter.direction, "center");
  assert.equal(nearCenter.targetTilt, 0.06);

  const left = computeSteering(0.2, 0.5, false);
  const right = computeSteering(0.8, 0.5, false);
  assert.ok(left.vx < 0 && left.direction === "left");
  assert.ok(right.vx > 0 && right.direction === "right");
  assert.equal(left.inCenterActionZone, false);

  const up = computeSteering(0.5, 0.2, false);
  const down = computeSteering(0.5, 0.8, false);
  assert.ok(up.targetTilt < 0.06 && up.direction === "up");
  assert.ok(down.targetTilt > 0.06 && down.direction === "down");

  const locked = computeSteering(0.15, 0.15, true);
  assert.equal(locked.vx, 0);
  assert.equal(locked.direction, "center");
});

test("Depth zoom smoothly maps hand size near/far to camera distance", () => {
  const far = computeDepthZoom(0.08);
  const mid = computeDepthZoom(0.215);
  const close = computeDepthZoom(0.38);

  assert.equal(far.zoomLevel, 0);
  assert.equal(far.targetDistance, 18.5);
  assert.equal(close.zoomLevel, 1);
  assert.ok(Math.abs(close.targetDistance - 6.8) < 1e-9);

  assert.ok(Math.abs(mid.zoomLevel - 0.5) < 0.01);
  assert.ok(mid.targetDistance > close.targetDistance && mid.targetDistance < far.targetDistance);
  assert.equal(computeDepthZoom(0.25, true).locked, true);
});

test("Palm-flip wrist roll detects flip with hysteresis for both left and right hands", () => {
  const lm = makeBaseHand();
  lm[0] = { x: 0.5, y: 0.8, z: 0 };
  lm[9] = { x: 0.5, y: 0.6, z: 0 }; // handSize = 0.2
  lm[5] = { x: 0.42, y: 0.62, z: 0 };
  lm[17] = { x: 0.58, y: 0.62, z: 0 }; // palmSpanX = -0.8 (left/back sign = -1)

  const facing = computePalmFacing(lm);
  assert.equal(facing.sign, -1);
  assert.equal(facing.isEdgeOn, false);

  // Right-hand style (initialSign = +1)
  assert.equal(evaluatePalmFlip(-0.45, 1, false), true, "Flip to back");
  assert.equal(evaluatePalmFlip(-0.1, 1, true), true, "Hold back through edge-on zone");
  assert.equal(evaluatePalmFlip(0.45, 1, true), false, "Flip back to front");

  // Left-hand style (initialSign = -1)
  assert.equal(evaluatePalmFlip(0.45, -1, false), true, "Left hand flips to back");
  assert.equal(evaluatePalmFlip(0.1, -1, true), true, "Left hand holds back in hysteresis zone");
  assert.equal(evaluatePalmFlip(-0.45, -1, true), false, "Left hand flips back to front");

  // Edge-on check
  lm[5] = { x: 0.49, y: 0.62, z: 0 };
  lm[17] = { x: 0.51, y: 0.62, z: 0 }; // palmSpanX = -0.1
  assert.equal(computePalmFacing(lm).isEdgeOn, true);
});

test("Thumb+Index V-Heart pose detects scale-invariantly without conflicting with other gestures", () => {
  const farV = buildPose("vheart", 0.55);
  const closeV = buildPose("vheart", 2.0);
  const farPose = analyzeHandPose(farV);
  const closePose = analyzeHandPose(closeV);

  assert.equal(farPose.isVHeartPose(false), true);
  assert.equal(closePose.isVHeartPose(false), true);
  assert.equal(farPose.isPinchPose(false), false);
  assert.equal(farPose.isOpenPalmPose, false);
  assert.equal(farPose.isClosedFistPose, false);

  // Hysteresis: slightly tighter thumb-index angle holds active V, while fist or open exits cleanly
  assert.equal(analyzeHandPose(buildPose("fist", 1.0)).isVHeartPose(true), false);
  assert.equal(analyzeHandPose(buildPose("open", 1.0)).isVHeartPose(true), false);
  assert.equal(analyzeHandPose(buildPose("pinch", 1.0)).isVHeartPose(true), false);
});

test("New gestures (peace, shaka, thumbsUp, rock) are recognized accurately, mutually exclusive, and scale-invariant", () => {
  const newCases = [
    { name: "peace", flag: "isPeacePose" },
    { name: "shaka", flag: "isShakaPose" },
    { name: "thumbsUp", flag: "isThumbsUpPose" },
    { name: "rock", flag: "isRockPose" },
  ];

  const allFlags = [
    "isOpenPalmPose",
    "isClosedFistPose",
    "isPeacePose",
    "isShakaPose",
    "isThumbsUpPose",
    "isRockPose",
  ];

  for (const scale of [0.55, 1.0, 2.1]) {
    for (const { name, flag } of newCases) {
      const pose = analyzeHandPose(buildPose(name, scale));
      assert.equal(pose[flag], true, `${name} should detect at scale ${scale}`);
      assert.equal(pose.isPinchPose(false), false, `${name} must not trigger pinch at scale ${scale}`);
      assert.equal(pose.isVHeartPose(false), false, `${name} must not trigger vheart at scale ${scale}`);
      for (const otherFlag of allFlags) {
        if (otherFlag !== flag) {
          assert.equal(pose[otherFlag], false, `${name} must not trigger ${otherFlag} at scale ${scale}`);
        }
      }
    }

    for (const existingName of ["open", "fist", "pinch", "vheart"]) {
      const existingPose = analyzeHandPose(buildPose(existingName, scale));
      for (const { name, flag } of newCases) {
        assert.equal(existingPose[flag], false, `${existingName} must not trigger ${name} at scale ${scale}`);
      }
    }
  }
});
