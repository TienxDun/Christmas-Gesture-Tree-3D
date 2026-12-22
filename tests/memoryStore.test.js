import test from "node:test";
import assert from "node:assert/strict";
import {
  WISH_PRESETS,
  formatDateInputToDisplay,
  parseDisplayDateToInput,
  formatTimestampToDisplay,
  sanitizeMemory,
  serializeMemories,
  buildVisibleMemories,
} from "../src/memoryStore.js";

test("Date helpers convert cleanly between ISO date picker and DD.MM.YYYY display", () => {
  assert.equal(formatDateInputToDisplay("2025-12-24"), "24.12.2025");
  assert.equal(formatDateInputToDisplay("invalid"), "");

  assert.equal(parseDisplayDateToInput("24.12.2025"), "2025-12-24");
  assert.equal(parseDisplayDateToInput("5/1/2026"), "2026-01-05");
  assert.equal(parseDisplayDateToInput("Giáng sinh 2024"), "");
  assert.equal(parseDisplayDateToInput("32.13.2025"), "");

  const ts = new Date(2025, 11, 25, 12, 0, 0).getTime();
  assert.equal(formatTimestampToDisplay(ts), "25.12.2025");
});

test("sanitizeMemory and serializeMemories strip runtime Image objects and clamp text length", () => {
  const raw = {
    id: "user-1",
    title: "   " + "A".repeat(70),
    date: "24.12.2025",
    wish: "W".repeat(220),
    imageDataUrl: "data:image/jpeg;base64,abc123",
    img: { width: 100, height: 100 },
  };
  const clean = sanitizeMemory(raw);
  assert.equal(clean.id, "user-1");
  assert.equal(clean.title.length, 48);
  assert.equal(clean.wish.length, 180);
  assert.equal(clean.isUser, true);
  assert.equal("img" in clean, false);

  const list = serializeMemories([raw, null, { id: "def-1", title: "Demo", scene: "forest" }]);
  assert.equal(list.length, 2);
  assert.equal(list[1].isUser, false);
  assert.ok(WISH_PRESETS.length >= 6);
});

test("buildVisibleMemories hides defaults only when user has uploaded photos and toggle is on", () => {
  const defaults = [
    { id: "d1", isUser: false },
    { id: "d2", isUser: false },
  ];
  const mixed = [
    { id: "u1", isUser: true },
    ...defaults,
  ];

  // No user photos yet -> always keep defaults visible
  assert.equal(buildVisibleMemories(defaults, true).length, 2);

  // Mixed + toggle off -> show all
  assert.equal(buildVisibleMemories(mixed, false).length, 3);

  // Mixed + toggle on -> show only user photos
  const onlyUser = buildVisibleMemories(mixed, true);
  assert.equal(onlyUser.length, 1);
  assert.equal(onlyUser[0].id, "u1");
});
