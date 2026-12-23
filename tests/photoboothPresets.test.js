import test from "node:test";
import assert from "node:assert/strict";

import {
  LAYOUTS,
  THEMES,
  FILTERS,
  getLayoutById,
  getThemeById,
  getFilterById,
  formatShotDate,
} from "../src/photobooth/presets.js";

test("photobooth layouts expose valid 4:3 slots inside the canvas", () => {
  for (const layout of LAYOUTS) {
    assert.equal(layout.slots.length, layout.shots, `${layout.id} slot count`);
    assert.ok(layout.width > 0 && layout.height > 0, `${layout.id} size`);
    for (const slot of layout.slots) {
      assert.ok(slot.x >= 0 && slot.y >= 0, `${layout.id} slot origin`);
      assert.ok(slot.w > 0 && slot.h > 0, `${layout.id} slot size`);
      assert.ok(slot.x + slot.w <= layout.width, `${layout.id} slot overflows width`);
      assert.ok(slot.y + slot.h <= layout.height, `${layout.id} slot overflows height`);
      assert.ok(Math.abs(slot.w / slot.h - 4 / 3) < 0.01, `${layout.id} slot must be 4:3`);
    }
  }
});

test("photobooth layout slots never overlap", () => {
  for (const layout of LAYOUTS) {
    for (let i = 0; i < layout.slots.length; i += 1) {
      for (let j = i + 1; j < layout.slots.length; j += 1) {
        const a = layout.slots[i];
        const b = layout.slots[j];
        const overlap =
          a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        assert.equal(overlap, false, `${layout.id} slots ${i} and ${j} overlap`);
      }
    }
  }
});

test("photobooth themes and filters have unique ids and required fields", () => {
  const themeIds = THEMES.map((theme) => theme.id);
  assert.equal(new Set(themeIds).size, themeIds.length);
  assert.ok(THEMES.some((theme) => theme.motif === "snow"));
  for (const theme of THEMES) {
    assert.equal(theme.bg.length, 2);
    for (const key of ["ink", "sub", "accent", "accentSoft", "trim", "mat", "matShadow", "tape"]) {
      assert.ok(theme[key], `${theme.id} missing ${key}`);
    }
    if (theme.bulbs) assert.ok(theme.bulbColors.length > 0, `${theme.id} bulbs need colors`);
  }

  const filterIds = FILTERS.map((filter) => filter.id);
  assert.equal(new Set(filterIds).size, filterIds.length);
  assert.equal(getFilterById("original").css, "none");
  assert.ok(FILTERS.length >= 10, "expected expanded trendy filter set");
  for (const filter of FILTERS) {
    assert.ok(filter.name && filter.css, `${filter.id} fields`);
    assert.equal(typeof filter.params.b, "number");
  }
});

test("photobooth lookups fall back to the first preset", () => {
  assert.equal(getLayoutById("missing").id, LAYOUTS[0].id);
  assert.equal(getThemeById(undefined).id, THEMES[0].id);
  assert.equal(getFilterById("nope").id, FILTERS[0].id);
});

test("formatShotDate pads day and month", () => {
  assert.equal(formatShotDate(new Date(2026, 0, 5)), "05.01.2026");
  assert.equal(formatShotDate(new Date(2026, 11, 24)), "24.12.2026");
});
