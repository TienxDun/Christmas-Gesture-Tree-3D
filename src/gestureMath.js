// Pure, scale-invariant hand gesture recognition math (zero DOM dependencies)

const FINGER_JOINTS = [
  { name: "index", mcp: 5, pip: 6, tip: 8 },
  { name: "middle", mcp: 9, pip: 10, tip: 12 },
  { name: "ring", mcp: 13, pip: 14, tip: 16 },
  { name: "pinky", mcp: 17, pip: 18, tip: 20 },
];

export const CENTER_DEADZONE_RADIUS = 0.08;
export const CENTER_ACTION_RADIUS = 0.18;
export const DEFAULT_TILT_X = 0.06;
export const PINCH_ENTER_RATIO = 0.34;
export const PINCH_EXIT_RATIO = 0.5;
export const HAND_SIZE_FAR = 0.09;
export const HAND_SIZE_CLOSE = 0.34;
export const CAMERA_DIST_FAR = 18.5;
export const CAMERA_DIST_NEAR = 6.8;
export const PALM_FLIP_THRESHOLD = 0.22;
export const PALM_EDGE_ON_THRESHOLD = 0.28;

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function computeHandSize(lm) {
  // Use the larger of wrist→middle MCP and index MCP→pinky MCP to stay robust across hand tilt
  return Math.max(dist2D(lm[0], lm[9]), dist2D(lm[5], lm[17]), 0.001);
}

function jointCosine(a, b, c) {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 < 1e-6 || m2 < 1e-6) return 0;
  return (v1x * v2x + v1y * v2y) / (m1 * m2);
}

export function isFingerExtended(lm, mcpIdx, pipIdx, tipIdx) {
  const wrist = lm[0];
  const straightness = jointCosine(lm[mcpIdx], lm[pipIdx], lm[tipIdx]);
  const tipDist = dist2D(lm[tipIdx], wrist);
  const pipDist = dist2D(lm[pipIdx], wrist);
  return straightness > 0.35 && tipDist > pipDist * 1.06;
}

export function isFingerCurled(lm, mcpIdx, pipIdx, tipIdx) {
  const wrist = lm[0];
  const straightness = jointCosine(lm[mcpIdx], lm[pipIdx], lm[tipIdx]);
  const tipDist = dist2D(lm[tipIdx], wrist);
  const pipDist = dist2D(lm[pipIdx], wrist);
  return straightness < 0.15 || tipDist < pipDist * 1.02;
}

export function analyzeHandPose(lm) {
  const handSize = computeHandSize(lm);
  const pinchDist = dist2D(lm[4], lm[8]);
  const pinchRatio = pinchDist / handSize;

  let extendedCount = 0;
  let curledCount = 0;
  let otherExtendedCount = 0;
  let otherCurledCount = 0;
  let indexExtended = false;
  const fingers = {};

  for (let i = 0; i < FINGER_JOINTS.length; i += 1) {
    const f = FINGER_JOINTS[i];
    const ext = isFingerExtended(lm, f.mcp, f.pip, f.tip);
    const curl = isFingerCurled(lm, f.mcp, f.pip, f.tip);
    fingers[f.name] = { extended: ext, curled: curl };
    if (ext) {
      extendedCount += 1;
      if (f.name === "index") {
        indexExtended = true;
      } else {
        otherExtendedCount += 1;
      }
    }
    if (curl) {
      curledCount += 1;
      if (f.name !== "index") {
        otherCurledCount += 1;
      }
    }
  }

  // Distance from thumb tip (4) to pinky MCP (17) normalized by palm size
  const thumbOpen = dist2D(lm[4], lm[17]) / handSize > 0.85;
  const thumbStraight = jointCosine(lm[2], lm[3], lm[4]) > 0.35;
  const thumbClearOfIndex = dist2D(lm[4], lm[5]) / handSize > 0.5;
  const thumbPointingUp = lm[4].y < lm[3].y && lm[4].y < lm[5].y - handSize * 0.22;

  const isThumbsUpPose =
    extendedCount === 0 && curledCount >= 3 && thumbStraight && thumbClearOfIndex && thumbPointingUp;
  const isClosedFistPose = (curledCount >= 4 || (extendedCount === 0 && curledCount >= 3)) && !isThumbsUpPose;
  const isPeacePose =
    fingers.index.extended &&
    fingers.middle.extended &&
    fingers.ring.curled &&
    fingers.pinky.curled &&
    pinchRatio > PINCH_ENTER_RATIO;
  const isShakaPose =
    thumbOpen &&
    thumbStraight &&
    fingers.pinky.extended &&
    fingers.index.curled &&
    fingers.middle.curled &&
    fingers.ring.curled &&
    pinchRatio > PINCH_ENTER_RATIO;
  const isRockPose =
    fingers.index.extended &&
    fingers.pinky.extended &&
    fingers.middle.curled &&
    fingers.ring.curled &&
    pinchRatio > PINCH_ENTER_RATIO;

  return {
    handSize,
    pinchRatio,
    extendedCount,
    curledCount,
    otherExtendedCount,
    otherCurledCount,
    indexExtended,
    thumbOpen,
    isOpenPalmPose: extendedCount === 4 && thumbOpen && pinchRatio > 0.42,
    isClosedFistPose,
    isThumbsUpPose,
    isPeacePose,
    isShakaPose,
    isRockPose,
    isPinchPose(wasPinching = false) {
      const threshold = wasPinching ? PINCH_EXIT_RATIO : PINCH_ENTER_RATIO;
      // Require at least 1 other finger extended so a closed fist never falsely triggers pinch
      return pinchRatio < threshold && otherExtendedCount >= 1;
    },
    isVHeartPose(wasActive = false) {
      if (wasActive) {
        return indexExtended && pinchRatio > 0.48 && otherExtendedCount === 0;
      }
      return indexExtended && thumbOpen && pinchRatio > 0.62 && otherExtendedCount === 0 && otherCurledCount >= 2;
    },
  };
}

export function computeSteering(mirroredPalmX, palmY, isLocked = false) {
  const ox = mirroredPalmX - 0.5;
  const oy = palmY - 0.5;
  const dist = Math.hypot(ox, oy);
  const inCenterActionZone = dist <= CENTER_ACTION_RADIUS;

  if (isLocked || dist <= CENTER_DEADZONE_RADIUS) {
    return {
      vx: 0,
      targetTilt: DEFAULT_TILT_X,
      direction: "center",
      offsetX: ox,
      offsetY: oy,
      dist,
      inCenterActionZone,
    };
  }

  const eff = Math.min(1, (dist - CENTER_DEADZONE_RADIUS) / (0.42 - CENTER_DEADZONE_RADIUS));
  const mag = Math.pow(eff, 1.25);
  const ux = ox / dist;
  const uy = oy / dist;

  // Direct target angular velocity & tilt from center origin (no runaway accumulation)
  const vx = ux * mag * 0.048;
  const rawTilt = DEFAULT_TILT_X + uy * mag * 0.3;
  const targetTilt = Math.max(-0.22, Math.min(0.34, rawTilt));

  let direction;
  if (Math.abs(ox) >= Math.abs(oy)) {
    direction = ox < 0 ? "left" : "right";
  } else {
    direction = oy < 0 ? "up" : "down";
  }

  return {
    vx,
    targetTilt,
    direction,
    offsetX: ox,
    offsetY: oy,
    dist,
    inCenterActionZone,
  };
}

export function computeDepthZoom(handSize, isLocked = false) {
  const raw = (handSize - HAND_SIZE_FAR) / (HAND_SIZE_CLOSE - HAND_SIZE_FAR);
  const zoomLevel = Math.max(0, Math.min(1, raw));
  const targetDistance = CAMERA_DIST_FAR + (CAMERA_DIST_NEAR - CAMERA_DIST_FAR) * zoomLevel;
  return {
    targetDistance,
    zoomLevel,
    locked: Boolean(isLocked),
  };
}

export function computePalmFacing(lm, handSize = computeHandSize(lm)) {
  const palmSpanX = (lm[5].x - lm[17].x) / Math.max(handSize, 0.001);
  return {
    palmSpanX,
    sign: palmSpanX >= 0 ? 1 : -1,
    isEdgeOn: Math.abs(palmSpanX) < PALM_EDGE_ON_THRESHOLD,
  };
}

export function evaluatePalmFlip(palmSpanX, initialSign, currentlyFlipped = false) {
  if (!initialSign) return Boolean(currentlyFlipped);
  const aligned = palmSpanX * initialSign;
  if (!currentlyFlipped && aligned < -PALM_FLIP_THRESHOLD) return true;
  if (currentlyFlipped && aligned > PALM_FLIP_THRESHOLD) return false;
  return Boolean(currentlyFlipped);
}
