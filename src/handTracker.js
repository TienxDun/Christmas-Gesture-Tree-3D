import {
  CENTER_DEADZONE_RADIUS,
  PINCH_ENTER_RATIO,
  analyzeHandPose,
  computeSteering,
  computeDepthZoom,
  computePalmFacing,
  evaluatePalmFlip,
} from "./gestureMath.js?v=shaka1";
import { buildVideoConstraints } from "./cameraDevices.js?v=cam1";

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const HOLD_FRAMES_REQUIRED = 11; // ~380ms at 28 FPS inference
const PINCH_CONFIRM_FRAMES = 2;
const PINCH_RELEASE_FRAMES = 4; // ~140ms debounce prevents flicker on 1-frame blips
const PINCH_EDGE_ON_RELEASE_FRAMES = 9; // ~315ms grace while wrist rolls through 90°
const VHEART_CONFIRM_FRAMES = 3;
const VHEART_RELEASE_FRAMES = 5;
const HAND_LOST_RELEASE_FRAMES = 5;
const PINCH_RETRIGGER_COOLDOWN_MS = 250;
const STILL_SPEED_THRESHOLD = 0.025;
const EMA_ALPHA = 0.38;
const DEPTH_EMA_ALPHA = 0.22;

const HOLD_RING_COLORS = {
  open: "#5fe6cf",
  fist: "#ffd88a",
  peace: "#f7b5cc",
  shaka: "#9be2ff",
  thumbsUp: "#ffe39a",
  rock: "#d7b8ff",
};

export class HandTracker {
  constructor({
    videoEl,
    canvasEl,
    onRotate,
    onZoom,
    onPinchStart,
    onPinchEnd,
    onFlipChange,
    onVHeartStart,
    onVHeartEnd,
    onOpenPalm,
    onClosedFist,
    onPeace,
    onShaka,
    onThumbsUp,
    onRock,
    onStatus,
  }) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext("2d");

    this.onRotate = onRotate || (() => {});
    this.onZoom = onZoom || (() => {});
    this.onPinchStart = onPinchStart || (() => {});
    this.onPinchEnd = onPinchEnd || (() => {});
    this.onFlipChange = onFlipChange || (() => {});
    this.onVHeartStart = onVHeartStart || (() => {});
    this.onVHeartEnd = onVHeartEnd || (() => {});
    this.onOpenPalm = onOpenPalm || (() => {});
    this.onClosedFist = onClosedFist || (() => {});
    this.onPeace = onPeace || (() => {});
    this.onShaka = onShaka || (() => {});
    this.onThumbsUp = onThumbsUp || (() => {});
    this.onRock = onRock || (() => {});
    this.onStatus = onStatus || (() => {});

    this.landmarker = null;
    this.stream = null;
    this.deviceId = "";
    this.activeDeviceId = "";
    this.running = false;
    this.rafId = null;
    this.lastVideoTime = -1;
    this.lastDetectTime = 0;
    this.minDetectInterval = 35;

    this.smoothPalmX = null;
    this.smoothPalmY = null;
    this.smoothHandSize = null;
    this.isPinching = false;
    this.pinchStreak = 0;
    this.pinchReleaseStreak = 0;
    this.pinchInitialSign = 0;
    this.pinchFlipped = false;
    this.isVHeart = false;
    this.vHeartStreak = 0;
    this.vHeartReleaseStreak = 0;
    this.handLostStreak = 0;
    this.lastPinchEndTime = 0;

    this.palmOpenStreak = 0;
    this.fistStreak = 0;
    this.fistFired = false;
    this.actionHoldKind = null;
    this.actionHoldStreak = 0;
    this.actionHoldFired = false;
    this.lastModeGesture = null;

    this.onStatus("Đã tắt camera", "idle", 0);
  }

  syncMode(mode) {
    this.lastModeGesture = mode === "nebula" ? "open" : "fist";
  }

  getActiveDeviceId() {
    return this.activeDeviceId;
  }

  async _openVideoStream(deviceId = "") {
    const requestedId = typeof deviceId === "string" ? deviceId.trim() : "";
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: buildVideoConstraints(requestedId),
        audio: false,
      });
    } catch (err) {
      if (requestedId && (err?.name === "OverconstrainedError" || err?.name === "NotFoundError")) {
        return navigator.mediaDevices.getUserMedia({
          video: buildVideoConstraints(""),
          audio: false,
        });
      }
      throw err;
    }
  }

  _syncActiveStreamMetadata(stream, fallbackId = "") {
    const track = stream?.getVideoTracks?.()[0];
    const reportedId = track?.getSettings?.().deviceId || "";
    this.activeDeviceId = reportedId || fallbackId || "";
    this.deviceId = this.activeDeviceId;
  }

  async start(deviceId = this.deviceId) {
    if (this.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Trình duyệt không hỗ trợ truy cập camera.");
    }

    this.onStatus("Đang tải mô hình nhận diện tay…", "idle", 0);

    if (!this.landmarker) {
      const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
      );

      const baseOpts = {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
      };
      const commonOpts = {
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      };

      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          ...commonOpts,
          baseOptions: { ...baseOpts, delegate: "GPU" },
        });
      } catch {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          ...commonOpts,
          baseOptions: { ...baseOpts, delegate: "CPU" },
        });
      }
    }

    this.onStatus("Đang xin quyền camera…", "idle", 0);
    this.stream = await this._openVideoStream(deviceId);
    this._syncActiveStreamMetadata(this.stream, deviceId);

    this.video.srcObject = this.stream;
    await this.video.play();

    this.canvas.width = this.video.videoWidth || 320;
    this.canvas.height = this.video.videoHeight || 240;
    this.lastVideoTime = -1;

    this.running = true;
    this.onStatus("Giơ tay lên trước camera nhé…", "idle", 0);
    this._loop();
  }

  async switchCamera(deviceId) {
    const nextId = typeof deviceId === "string" ? deviceId.trim() : "";
    if (!this.running) {
      this.deviceId = nextId;
      return this.deviceId;
    }

    const prevDeviceId = this.activeDeviceId;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.video.srcObject = null;

    try {
      this.stream = await this._openVideoStream(nextId);
      this._syncActiveStreamMetadata(this.stream, nextId);
      this.video.srcObject = this.stream;
      await this.video.play();
      this.canvas.width = this.video.videoWidth || 320;
      this.canvas.height = this.video.videoHeight || 240;
      this.lastVideoTime = -1;
      this._resetState();
      this.onStatus("Giơ tay lên trước camera nhé…", "idle", 0);
      this._loop();
      return this.activeDeviceId;
    } catch (err) {
      if (prevDeviceId && prevDeviceId !== nextId) {
        try {
          this.stream = await this._openVideoStream(prevDeviceId);
          this._syncActiveStreamMetadata(this.stream, prevDeviceId);
          this.video.srcObject = this.stream;
          await this.video.play();
          this.canvas.width = this.video.videoWidth || 320;
          this.canvas.height = this.video.videoHeight || 240;
          this.lastVideoTime = -1;
          this._loop();
        } catch {
          this.stop();
        }
      } else {
        this.stop();
      }
      throw err;
    }
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.isPinching) {
      this.isPinching = false;
      this.onPinchEnd();
    }
    if (this.isVHeart) {
      this.isVHeart = false;
      this.onVHeartEnd();
    }
    this._resetState();
    this.onStatus("Đã tắt camera", "idle", 0);
  }

  _resetState() {
    this.smoothPalmX = null;
    this.smoothPalmY = null;
    this.smoothHandSize = null;
    this.isPinching = false;
    this.pinchStreak = 0;
    this.pinchReleaseStreak = 0;
    this.pinchInitialSign = 0;
    this.pinchFlipped = false;
    this.isVHeart = false;
    this.vHeartStreak = 0;
    this.vHeartReleaseStreak = 0;
    this.handLostStreak = 0;
    this.palmOpenStreak = 0;
    this.fistStreak = 0;
    this.fistFired = false;
    this.actionHoldKind = null;
    this.actionHoldStreak = 0;
    this.actionHoldFired = false;
  }

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(() => this._loop());

    if (!this.landmarker || this.video.readyState < 2) return;
    if (this.video.currentTime === this.lastVideoTime) return;
    const now = performance.now();
    if (now - this.lastDetectTime < this.minDetectInterval) return;
    this.lastDetectTime = now;
    this.lastVideoTime = this.video.currentTime;

    const results = this.landmarker.detectForVideo(this.video, now);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this._drawZoneGuides();

    if (!results.landmarks || results.landmarks.length === 0) {
      if (this.isPinching || this.isVHeart) {
        this.handLostStreak += 1;
        if (this.handLostStreak >= HAND_LOST_RELEASE_FRAMES) {
          const wasPinching = this.isPinching;
          const wasVHeart = this.isVHeart;
          this._resetState();
          if (wasPinching) this.onPinchEnd();
          if (wasVHeart) this.onVHeartEnd();
          this.onStatus("Giơ tay lên trước camera nhé…", "idle", 0);
        }
        return;
      }
      this._resetState();
      this.onStatus("Giơ tay lên trước camera nhé…", "idle", 0);
      return;
    }

    this.handLostStreak = 0;
    const lm = results.landmarks[0];
    const visual = this._interpretGesture(lm, now);
    this._drawSkeleton(lm, visual);
  }

  _drawZoneGuides() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const deadR = CENTER_DEADZONE_RADIUS * Math.min(w, h);

    ctx.save();
    // Center crosshair axes (+)
    ctx.strokeStyle = "rgba(255, 240, 200, 0.34)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();

    // Neutral center bullseye circle
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255, 224, 148, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, deadR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 224, 148, 0.7)";
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawSkeleton(lm, visual) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.save();
    // Live steering vector from center origin (w/2, h/2) to palm center
    if (visual.steer && visual.steer.direction !== "center") {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const px = (1 - (visual.steer.offsetX + 0.5)) * w;
      const py = (visual.steer.offsetY + 0.5) * h;
      ctx.strokeStyle = "rgba(95, 230, 207, 0.85)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = "#5fe6cf";
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255, 240, 200, 0.72)";
    ctx.lineWidth = 1.8;
    HAND_CONNECTIONS.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
      ctx.stroke();
    });

    // Pinch proximity indicator line between thumb (4) and index (8)
    const closeness = Math.max(0, Math.min(1, 1 - (visual.pinchRatio - PINCH_ENTER_RATIO) / 0.45));
    if (closeness > 0.15) {
      ctx.strokeStyle = visual.pinchTriggered
        ? "#5fe6cf"
        : `rgba(95, 230, 207, ${0.3 + closeness * 0.65})`;
      ctx.lineWidth = 1.8 + closeness * 2.2;
      ctx.beginPath();
      ctx.moveTo(lm[4].x * w, lm[4].y * h);
      ctx.lineTo(lm[8].x * w, lm[8].y * h);
      ctx.stroke();
    }

    // Glowing rose-pink highlight along Thumb → Wrist → Index when holding V-Heart pose
    if (visual.isVHeart) {
      ctx.strokeStyle = "#ff8fb8";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(lm[4].x * w, lm[4].y * h);
      ctx.lineTo(lm[2].x * w, lm[2].y * h);
      ctx.lineTo(lm[0].x * w, lm[0].y * h);
      ctx.lineTo(lm[5].x * w, lm[5].y * h);
      ctx.lineTo(lm[8].x * w, lm[8].y * h);
      ctx.stroke();
    }

    // Hold-charge ring around palm (landmark 9) for hold gestures
    if (visual.holdProgress > 0.04) {
      const px = lm[9].x * w;
      const py = lm[9].y * h;
      const ringColor = HOLD_RING_COLORS[visual.holdKind] || "#ffd88a";
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(px, py, 20, -Math.PI / 2, -Math.PI / 2 + visual.holdProgress * Math.PI * 2);
      ctx.stroke();
    }

    // Subtle zoom gauge bar (raw left edge renders on right edge after CSS scaleX(-1) mirror)
    if (typeof visual.zoomLevel === "number") {
      const barH = h * 0.56;
      const barX = 7;
      const barTop = (h - barH) * 0.5;
      ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
      ctx.fillRect(barX, barTop, 3, barH);
      const fillH = Math.max(2, barH * visual.zoomLevel);
      ctx.fillStyle = visual.zoomLocked ? "rgba(95, 230, 207, 0.35)" : "#5fe6cf";
      ctx.fillRect(barX, barTop + barH - fillH, 3, fillH);
    }

    lm.forEach((p, idx) => {
      const isPinchFinger = idx === 4 || idx === 8;
      const isTip = idx === 12 || idx === 16 || idx === 20;
      ctx.fillStyle = isPinchFinger
        ? (visual.isVHeart ? "#ff8fb8" : "#5fe6cf")
        : isTip
          ? "#ffe39a"
          : "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, isPinchFinger ? 4.4 : isTip ? 3.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  _interpretGesture(lm, now) {
    const pose = analyzeHandPose(lm);

    // Gentle EMA smooth on hand size for jitter-free depth zoom
    if (this.smoothHandSize === null) {
      this.smoothHandSize = pose.handSize;
    } else {
      this.smoothHandSize += (pose.handSize - this.smoothHandSize) * DEPTH_EMA_ALPHA;
    }

    // EMA smooth palm position & measure palm speed
    const rawX = lm[9].x;
    const rawY = lm[9].y;
    let palmSpeed = 0;
    if (this.smoothPalmX === null || this.smoothPalmY === null) {
      this.smoothPalmX = rawX;
      this.smoothPalmY = rawY;
    } else {
      const prevX = this.smoothPalmX;
      const prevY = this.smoothPalmY;
      this.smoothPalmX += (rawX - this.smoothPalmX) * EMA_ALPHA;
      this.smoothPalmY += (rawY - this.smoothPalmY) * EMA_ALPHA;
      palmSpeed = Math.hypot(this.smoothPalmX - prevX, this.smoothPalmY - prevY);
    }

    const mirroredX = 1 - this.smoothPalmX;
    const isStill = palmSpeed < STILL_SPEED_THRESHOLD;

    // 1. Hold-to-view Pinch + wrist-roll palm-flip to flip the opened card
    const facing = computePalmFacing(lm, pose.handSize);
    const pinchCandidate = pose.isPinchPose(this.isPinching) && !pose.isClosedFistPose;
    let pinchTriggered = false;

    if (!this.isPinching) {
      if (pinchCandidate) {
        this.pinchStreak += 1;
        if (this.pinchStreak >= PINCH_CONFIRM_FRAMES && now - this.lastPinchEndTime > PINCH_RETRIGGER_COOLDOWN_MS) {
          this.isPinching = true;
          this.pinchReleaseStreak = 0;
          this.pinchInitialSign = facing.isEdgeOn ? 0 : facing.sign;
          this.pinchFlipped = false;
          this.palmOpenStreak = 0;
          this.fistStreak = 0;
          if (this.isVHeart) {
            this.isVHeart = false;
            this.vHeartStreak = 0;
            this.vHeartReleaseStreak = 0;
            this.onVHeartEnd();
          }
          pinchTriggered = true;
          this.onPinchStart();
        }
      } else {
        this.pinchStreak = 0;
      }
    } else {
      if (this.pinchInitialSign === 0 && !facing.isEdgeOn) {
        this.pinchInitialSign = facing.sign;
      }

      if (pinchCandidate) {
        this.pinchReleaseStreak = 0;
        pinchTriggered = true;
      } else {
        this.pinchReleaseStreak += 1;
        const releaseLimit = facing.isEdgeOn ? PINCH_EDGE_ON_RELEASE_FRAMES : PINCH_RELEASE_FRAMES;
        if (this.pinchReleaseStreak >= releaseLimit || pose.isClosedFistPose) {
          this.isPinching = false;
          this.pinchStreak = 0;
          this.pinchReleaseStreak = 0;
          this.pinchInitialSign = 0;
          this.pinchFlipped = false;
          this.lastPinchEndTime = now;
          this.onPinchEnd();
        }
      }

      if (this.isPinching && this.pinchInitialSign !== 0) {
        const nextFlipped = evaluatePalmFlip(facing.palmSpanX, this.pinchInitialSign, this.pinchFlipped);
        if (nextFlipped !== this.pinchFlipped) {
          this.pinchFlipped = nextFlipped;
          this.onFlipChange(nextFlipped);
        }
      }
    }

    // 1b. Hold-to-Heart V pose (thumb + index extended into V, other fingers curled)
    const vCandidate = !this.isPinching && pose.isVHeartPose(this.isVHeart);
    if (!this.isVHeart) {
      if (vCandidate) {
        this.vHeartStreak += 1;
        if (this.vHeartStreak >= VHEART_CONFIRM_FRAMES) {
          this.isVHeart = true;
          this.vHeartReleaseStreak = 0;
          this.palmOpenStreak = 0;
          this.fistStreak = 0;
          this.onVHeartStart();
        }
      } else {
        this.vHeartStreak = 0;
      }
    } else if (vCandidate) {
      this.vHeartReleaseStreak = 0;
    } else {
      this.vHeartReleaseStreak += 1;
      if (this.vHeartReleaseStreak >= VHEART_RELEASE_FRAMES) {
        this.isVHeart = false;
        this.vHeartStreak = 0;
        this.vHeartReleaseStreak = 0;
        this.onVHeartEnd();
      }
    }

    // 2. Compute 2D center-origin steering vector first so open-hand steering never triggers Nebula
    const steer = computeSteering(mirroredX, this.smoothPalmY, this.isPinching);

    let holdProgress = 0;
    let holdKind = null;
    const actionHoldCandidate = !isStill
      ? null
      : pose.isPeacePose
        ? {
            kind: "peace",
            holdText: "✌️ Giữ yên 2 ngón…",
            doneText: "✌️ Đã đổi màu cây thông!",
            callback: this.onPeace,
          }
        : pose.isShakaPose
          ? {
              kind: "shaka",
              holdText: "🤙 Giữ yên ngón cái & út…",
              doneText: "🤙 Đã đổi hình bầu trời sao!",
              callback: this.onShaka,
            }
          : pose.isThumbsUpPose
            ? {
                kind: "thumbsUp",
                holdText: "👍 Giữ yên ngón cái…",
                doneText: "👍 Đã bật / tắt nhạc!",
                callback: this.onThumbsUp,
              }
            : pose.isRockPose
              ? {
                  kind: "rock",
                  holdText: "🤟 Giữ yên trỏ & út…",
                  doneText: "🤟 Đã bật / tắt vòng quay ngựa gỗ!",
                  callback: this.onRock,
                }
              : null;

    if (this.isPinching) {
      this.palmOpenStreak = 0;
      this.fistStreak = 0;
      this.actionHoldKind = null;
      this.actionHoldStreak = 0;
      this.actionHoldFired = false;
      this.onRotate(0, steer.targetTilt, false);
      this.onStatus(
        this.pinchFlipped
          ? "🔄 Đang xem mặt sau · Xoay lại để lật"
          : "👌 Đang xem ảnh · Xoay cổ tay lật lời chúc",
        this.pinchFlipped ? "flip" : "pinch",
        1
      );
    } else if (this.isVHeart) {
      this.palmOpenStreak = 0;
      this.fistStreak = 0;
      this.actionHoldKind = null;
      this.actionHoldStreak = 0;
      this.actionHoldFired = false;
      this.onRotate(steer.vx, steer.targetTilt, steer.direction !== "center");
      this.onStatus("💖 Đang hiện hình Trái tim · Thả tay để về như cũ", "vheart", 1);
    } else if (pose.isOpenPalmPose && isStill && this.lastModeGesture !== "open") {
      this.palmOpenStreak = Math.min(HOLD_FRAMES_REQUIRED, this.palmOpenStreak + 1);
      this.fistStreak = Math.max(0, this.fistStreak - 1);
      this.actionHoldKind = null;
      this.actionHoldStreak = 0;
      this.actionHoldFired = false;
      holdKind = "open";
      holdProgress = this.palmOpenStreak / HOLD_FRAMES_REQUIRED;
      if (this.palmOpenStreak >= HOLD_FRAMES_REQUIRED) {
        this.lastModeGesture = "open";
        this.onOpenPalm();
      }
      this.onRotate(0, steer.targetTilt, false);
      this.onStatus(
        this.palmOpenStreak >= HOLD_FRAMES_REQUIRED ? "🖐️ Đã tách thành bầu trời sao!" : "🖐️ Giữ yên xòe tay…",
        "open",
        holdProgress
      );
    } else if (pose.isClosedFistPose && isStill) {
      this.fistStreak = Math.min(HOLD_FRAMES_REQUIRED, this.fistStreak + 1);
      this.palmOpenStreak = Math.max(0, this.palmOpenStreak - 1);
      this.actionHoldKind = null;
      this.actionHoldStreak = 0;
      this.actionHoldFired = false;
      holdKind = "fist";
      holdProgress = this.fistStreak / HOLD_FRAMES_REQUIRED;
      if (this.fistStreak >= HOLD_FRAMES_REQUIRED && !this.fistFired) {
        this.fistFired = true;
        this.lastModeGesture = "fist";
        this.onClosedFist();
      }
      const isSteering = steer.direction !== "center";
      this.onRotate(steer.vx, steer.targetTilt, isSteering);
      if (this.fistStreak >= HOLD_FRAMES_REQUIRED && isSteering) {
        const fistDirLabel = {
          left: "✊ Đang xoay trái",
          right: "✊ Đang xoay phải",
          up: "✊ Đang ngước lên",
          down: "✊ Đang cúi xuống",
        }[steer.direction];
        this.onStatus(fistDirLabel, "rotate", 0);
      } else {
        this.onStatus(
          this.fistStreak >= HOLD_FRAMES_REQUIRED ? "✊ Đã gom về cây thông & đóng ảnh" : "✊ Giữ yên nắm tay…",
          "fist",
          holdProgress
        );
      }
    } else if (actionHoldCandidate) {
      this.palmOpenStreak = Math.max(0, this.palmOpenStreak - 1);
      this.fistStreak = Math.max(0, this.fistStreak - 1);
      if (this.fistStreak === 0) {
        this.fistFired = false;
      }
      if (this.actionHoldKind === actionHoldCandidate.kind) {
        this.actionHoldStreak = Math.min(HOLD_FRAMES_REQUIRED, this.actionHoldStreak + 1);
      } else {
        this.actionHoldKind = actionHoldCandidate.kind;
        this.actionHoldStreak = 1;
        this.actionHoldFired = false;
      }
      holdKind = actionHoldCandidate.kind;
      holdProgress = this.actionHoldStreak / HOLD_FRAMES_REQUIRED;
      if (this.actionHoldStreak >= HOLD_FRAMES_REQUIRED && !this.actionHoldFired) {
        this.actionHoldFired = true;
        actionHoldCandidate.callback();
      }
      this.onRotate(0, steer.targetTilt, false);
      this.onStatus(
        this.actionHoldStreak >= HOLD_FRAMES_REQUIRED ? actionHoldCandidate.doneText : actionHoldCandidate.holdText,
        actionHoldCandidate.kind,
        holdProgress
      );
    } else {
      this.palmOpenStreak = Math.max(0, this.palmOpenStreak - 1);
      this.fistStreak = Math.max(0, this.fistStreak - 1);
      if (this.fistStreak === 0) {
        this.fistFired = false;
      }
      this.actionHoldStreak = Math.max(0, this.actionHoldStreak - 1);
      if (this.actionHoldStreak === 0) {
        this.actionHoldKind = null;
        this.actionHoldFired = false;
      }

      // 3. Direct 2D center-origin crosshair steering
      const isSteering = steer.direction !== "center";
      this.onRotate(steer.vx, steer.targetTilt, isSteering);
      if (isSteering) {
        const dirLabel = {
          left: "👋 Đang xoay trái",
          right: "👋 Đang xoay phải",
          up: "👋 Đang ngước lên",
          down: "👋 Đang cúi xuống",
        }[steer.direction];
        this.onStatus(dirLabel, "rotate", 0);
      } else {
        this.onStatus("✋ Tay đang ở giữa · Di tay để xoay", "idle", 0);
      }
    }

    // 4. Depth zoom (near = zoom in, far = zoom out), locked ONLY while pinching to view a photo
    const zoom = computeDepthZoom(this.smoothHandSize, this.isPinching);
    if (!zoom.locked) {
      this.onZoom(zoom.targetDistance, zoom.zoomLevel);
    }

    return {
      pinchRatio: pose.pinchRatio,
      pinchTriggered,
      isVHeart: this.isVHeart,
      holdKind,
      holdProgress,
      steer,
      zoomLevel: zoom.zoomLevel,
      zoomLocked: zoom.locked,
    };
  }
}
