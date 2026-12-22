// Pure helpers for camera device enumeration, filtering, labeling, and constraints

const USB_ID_SUFFIX_RE = /\s*\([0-9a-fA-F]{4}:[0-9a-fA-F]{4}\)\s*$/;

export function formatCameraLabel(label, index = 0) {
  const cleaned = typeof label === "string" ? label.replace(USB_ID_SUFFIX_RE, "").trim() : "";
  return cleaned || `Camera ${index + 1}`;
}

export function normalizeVideoInputs(devices) {
  if (!Array.isArray(devices)) return [];
  const seen = new Set();
  const cameras = [];
  for (const device of devices) {
    if (!device || device.kind !== "videoinput") continue;
    const deviceId = typeof device.deviceId === "string" ? device.deviceId.trim() : "";
    if (!deviceId || seen.has(deviceId)) continue;
    seen.add(deviceId);
    cameras.push({
      deviceId,
      label: formatCameraLabel(device.label, cameras.length),
    });
  }
  return cameras;
}

export function shouldShowCameraPicker(cameras) {
  return Array.isArray(cameras) && cameras.length >= 2;
}

export function resolveCameraSelection(cameras, preferredId = "", activeId = "") {
  if (!Array.isArray(cameras) || cameras.length === 0) return "";
  if (activeId && cameras.some((cam) => cam.deviceId === activeId)) return activeId;
  if (preferredId && cameras.some((cam) => cam.deviceId === preferredId)) return preferredId;
  return cameras[0].deviceId;
}

export function getNextCameraId(cameras, currentId = "") {
  if (!shouldShowCameraPicker(cameras)) return "";
  const idx = cameras.findIndex((cam) => cam.deviceId === currentId);
  if (idx === -1) return cameras[0].deviceId;
  return cameras[(idx + 1) % cameras.length].deviceId;
}

export function buildVideoConstraints(deviceId = "") {
  const id = typeof deviceId === "string" ? deviceId.trim() : "";
  const constraints = {
    width: { ideal: 320 },
    height: { ideal: 240 },
  };
  if (id) {
    constraints.deviceId = { exact: id };
  } else {
    constraints.facingMode = "user";
  }
  return constraints;
}
