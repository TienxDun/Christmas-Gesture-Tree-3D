// Hardware-aware quality profiles & auto-detection for smooth mid-tier/low-end performance

export const QUALITY_PROFILES = Object.freeze({
  high: Object.freeze({
    id: "high",
    dprCap: 1.5,
    bloom: true,
    pmrem: true,
    treeParticles: 5800,
    ribbonParticles: 640,
    snowParticles: 480,
    targetFps: 60,
    ecoBackdrop: false,
  }),
  eco: Object.freeze({
    id: "eco",
    dprCap: 1.0,
    bloom: false,
    pmrem: false,
    treeParticles: 2400,
    ribbonParticles: 280,
    snowParticles: 240,
    targetFps: 45,
    ecoBackdrop: true,
  }),
});

export function getQualityProfile(mode) {
  return mode === "eco" ? QUALITY_PROFILES.eco : QUALITY_PROFILES.high;
}

export function detectDefaultQuality(env = {}) {
  const {
    hasSavedPreference = false,
    savedQuality = "high",
    reducedMotion = false,
    hardwareConcurrency,
    deviceMemory,
    viewportWidth,
  } = env;

  if (hasSavedPreference && (savedQuality === "high" || savedQuality === "eco")) {
    return savedQuality;
  }

  if (reducedMotion) return "eco";

  const cores = Number(hardwareConcurrency);
  if (Number.isFinite(cores) && cores > 0 && cores <= 4) return "eco";

  const mem = Number(deviceMemory);
  if (Number.isFinite(mem) && mem > 0 && mem <= 4) return "eco";

  const width = Number(viewportWidth);
  if (Number.isFinite(width) && width > 0 && width <= 768) return "eco";

  return "high";
}

export function readBrowserHardwareEnv() {
  if (typeof window === "undefined") return {};
  return {
    reducedMotion: Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches),
    hardwareConcurrency: typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined,
    deviceMemory: typeof navigator !== "undefined" ? navigator.deviceMemory : undefined,
    viewportWidth: window.innerWidth,
  };
}
