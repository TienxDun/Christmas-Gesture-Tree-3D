import test from "node:test";
import assert from "node:assert/strict";
import { QUALITY_PROFILES, getQualityProfile, detectDefaultQuality } from "../src/perfConfig.js";

test("detectDefaultQuality respects explicit saved preference above hardware heuristics", () => {
  assert.equal(
    detectDefaultQuality({
      hasSavedPreference: true,
      savedQuality: "high",
      hardwareConcurrency: 2,
      deviceMemory: 2,
      viewportWidth: 390,
    }),
    "high"
  );
  assert.equal(
    detectDefaultQuality({
      hasSavedPreference: true,
      savedQuality: "eco",
      hardwareConcurrency: 16,
      deviceMemory: 32,
      viewportWidth: 1920,
    }),
    "eco"
  );
});

test("detectDefaultQuality auto-selects eco for low/mid-tier, mobile, or reduced-motion devices", () => {
  assert.equal(detectDefaultQuality({ reducedMotion: true, hardwareConcurrency: 16, viewportWidth: 1440 }), "eco");
  assert.equal(detectDefaultQuality({ hardwareConcurrency: 4, deviceMemory: 8, viewportWidth: 1366 }), "eco");
  assert.equal(detectDefaultQuality({ hardwareConcurrency: 8, deviceMemory: 4, viewportWidth: 1366 }), "eco");
  assert.equal(detectDefaultQuality({ hardwareConcurrency: 8, deviceMemory: 8, viewportWidth: 412 }), "eco");
});

test("detectDefaultQuality selects high for strong desktop hardware and returns valid profiles", () => {
  assert.equal(detectDefaultQuality({ hardwareConcurrency: 8, deviceMemory: 8, viewportWidth: 1440 }), "high");
  assert.equal(getQualityProfile("eco").bloom, false);
  assert.equal(getQualityProfile("eco").pmrem, false);
  assert.equal(getQualityProfile("high").bloom, true);
  assert.ok(QUALITY_PROFILES.eco.treeParticles < QUALITY_PROFILES.high.treeParticles);
  assert.ok(QUALITY_PROFILES.eco.dprCap <= QUALITY_PROFILES.high.dprCap);
});
