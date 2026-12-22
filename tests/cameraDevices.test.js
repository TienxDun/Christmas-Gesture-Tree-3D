import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCameraLabel,
  normalizeVideoInputs,
  shouldShowCameraPicker,
  resolveCameraSelection,
  getNextCameraId,
  buildVideoConstraints,
} from "../src/cameraDevices.js";

test("shouldShowCameraPicker returns true only when at least 2 cameras exist", () => {
  assert.equal(shouldShowCameraPicker([]), false);
  assert.equal(shouldShowCameraPicker([{ deviceId: "cam-1", label: "Webcam" }]), false);
  assert.equal(
    shouldShowCameraPicker([
      { deviceId: "cam-1", label: "Webcam 1" },
      { deviceId: "cam-2", label: "Webcam 2" },
    ]),
    true
  );
  assert.equal(
    shouldShowCameraPicker([
      { deviceId: "cam-1", label: "Webcam 1" },
      { deviceId: "cam-2", label: "Webcam 2" },
      { deviceId: "cam-3", label: "Webcam 3" },
    ]),
    true
  );
});

test("formatCameraLabel strips trailing USB hardware IDs and falls back safely", () => {
  assert.equal(formatCameraLabel("Integrated Webcam (0c45:6723)", 0), "Integrated Webcam");
  assert.equal(formatCameraLabel("  USB Camera  (046D:0825)  ", 1), "USB Camera");
  assert.equal(formatCameraLabel("", 0), "Camera 1");
  assert.equal(formatCameraLabel("   ", 2), "Camera 3");
});

test("normalizeVideoInputs filters non-video, empty deviceIds, duplicates, and cleans labels", () => {
  const raw = [
    { kind: "audioinput", deviceId: "mic-1", label: "Default Mic" },
    { kind: "videoinput", deviceId: "", label: "Hidden before permission" },
    { kind: "videoinput", deviceId: "cam-a", label: "Built-in Camera (0c45:6723)" },
    { kind: "videoinput", deviceId: "cam-a", label: "Duplicate Camera" },
    { kind: "videoinput", deviceId: "cam-b", label: "" },
    { kind: "videooutput", deviceId: "out-1", label: "Speaker" },
  ];
  assert.deepEqual(normalizeVideoInputs(raw), [
    { deviceId: "cam-a", label: "Built-in Camera" },
    { deviceId: "cam-b", label: "Camera 2" },
  ]);
  assert.deepEqual(normalizeVideoInputs(null), []);
});

test("resolveCameraSelection prioritizes activeId, then preferredId, then first camera", () => {
  const cams = [
    { deviceId: "cam-1", label: "Camera 1" },
    { deviceId: "cam-2", label: "Camera 2" },
  ];
  assert.equal(resolveCameraSelection([], "cam-1", "cam-2"), "");
  assert.equal(resolveCameraSelection(cams, "cam-1", "cam-2"), "cam-2");
  assert.equal(resolveCameraSelection(cams, "cam-2", "missing"), "cam-2");
  assert.equal(resolveCameraSelection(cams, "missing", ""), "cam-1");
});

test("getNextCameraId cycles through available cameras and returns empty string for fewer than 2", () => {
  assert.equal(getNextCameraId([], ""), "");
  assert.equal(getNextCameraId([{ deviceId: "cam-1", label: "Camera 1" }], "cam-1"), "");

  const cams = [
    { deviceId: "cam-1", label: "Camera 1" },
    { deviceId: "cam-2", label: "Camera 2" },
    { deviceId: "cam-3", label: "Camera 3" },
  ];
  assert.equal(getNextCameraId(cams, "cam-1"), "cam-2");
  assert.equal(getNextCameraId(cams, "cam-3"), "cam-1");
  assert.equal(getNextCameraId(cams, "unknown"), "cam-1");
});

test("buildVideoConstraints uses exact deviceId when provided and facingMode user otherwise", () => {
  assert.deepEqual(buildVideoConstraints("cam-42"), {
    width: { ideal: 320 },
    height: { ideal: 240 },
    deviceId: { exact: "cam-42" },
  });
  assert.deepEqual(buildVideoConstraints(""), {
    width: { ideal: 320 },
    height: { ideal: 240 },
    facingMode: "user",
  });
  assert.deepEqual(buildVideoConstraints("   "), {
    width: { ideal: 320 },
    height: { ideal: 240 },
    facingMode: "user",
  });
});
