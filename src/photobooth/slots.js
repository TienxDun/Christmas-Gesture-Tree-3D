// Pure helpers for the photobooth shot tray and ordered frame slots

export const MIN_SHOTS = 4;
export const MAX_SHOTS = 10;
export const SHOT_COUNT_OPTIONS = Array.from(
  { length: (MAX_SHOTS - MIN_SHOTS) / 2 + 1 },
  (_, i) => MIN_SHOTS + i * 2
);

function snapShotCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const even = Math.round(n / 2) * 2;
  return Math.min(MAX_SHOTS, Math.max(MIN_SHOTS, even));
}

export function clampShotCount(value, fallback = MIN_SHOTS) {
  const snapped = snapShotCount(value);
  if (snapped !== null) return snapped;
  return snapShotCount(fallback) ?? MIN_SHOTS;
}

/* Live preview only shows the leading uploads in order, leaving the rest empty. */
export function prefixSlots(count, pool = []) {
  const next = new Array(count).fill(null);
  for (let i = 0; i < count; i += 1) next[i] = pool[i] || null;
  return next;
}

export function autoFillSlots(count, pool = []) {
  const next = new Array(count).fill(null);
  if (!pool.length) return next;
  for (let i = 0; i < count; i += 1) next[i] = pool[i % pool.length];
  return next;
}

export function resizeSlots(slots, count, pool = [], { fill = false } = {}) {
  const next = new Array(count).fill(null);
  for (let i = 0; i < count; i += 1) next[i] = slots[i] || null;
  if (fill && pool.length) {
    const used = new Set(next.filter(Boolean));
    const unused = pool.filter((photo) => !used.has(photo));
    let cursor = 0;
    for (let i = 0; i < count; i += 1) {
      if (next[i]) continue;
      if (cursor < unused.length) {
        next[i] = unused[cursor];
        cursor += 1;
      } else {
        next[i] = pool[i % pool.length];
      }
    }
  }
  return next;
}

/* Places a photo into a slot; other slots stay as they are. */
export function placePhoto(slots, slotIndex, photo) {
  const next = slots.slice();
  const count = next.length;
  if (!count || !photo) return { slots: next, nextSlot: slotIndex };
  const slot = Math.min(Math.max(0, Number(slotIndex) || 0), count - 1);
  next[slot] = photo;
  const nextSlot = count === 1 ? 0 : (slot + 1) % count;
  return { slots: next, nextSlot };
}

export function swapSlots(slots, from, to) {
  const next = slots.slice();
  const count = next.length;
  const a = Number(from);
  const b = Number(to);
  if (!count || !Number.isInteger(a) || !Number.isInteger(b)) return next;
  if (a === b || a < 0 || b < 0 || a >= count || b >= count) return next;
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

export function slotNumberForPhoto(slots, photo) {
  const idx = slots.indexOf(photo);
  return idx >= 0 ? idx + 1 : 0;
}
