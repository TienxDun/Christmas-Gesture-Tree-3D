import test from "node:test";
import assert from "node:assert/strict";
import {
  YT_TRACKS_STORAGE_KEY,
  MAX_YT_TRACKS,
  parseYouTubeVideoId,
  sanitizeYouTubeTracks,
  loadYouTubeTracks,
  saveYouTubeTracks,
} from "../src/youtubeUtils.js";

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("parseYouTubeVideoId parses supported YouTube URL formats and raw 11-char IDs", () => {
  const id = "dQw4w9WgXcQ";
  assert.equal(parseYouTubeVideoId(id), id);
  assert.equal(parseYouTubeVideoId(`  https://www.youtube.com/watch?v=${id}&t=42s  `), id);
  assert.equal(parseYouTubeVideoId(`https://music.youtube.com/watch?v=${id}&list=RD123`), id);
  assert.equal(parseYouTubeVideoId(`https://youtu.be/${id}?si=abc`), id);
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/shorts/${id}`), id);
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/embed/${id}?autoplay=1`), id);
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/live/${id}`), id);
  assert.equal(parseYouTubeVideoId(`youtube.com/watch?v=${id}`), id);
  assert.equal(parseYouTubeVideoId(`youtu.be/${id}`), id);
});

test("parseYouTubeVideoId rejects non-YouTube domains, invalid IDs, and junk input", () => {
  assert.equal(parseYouTubeVideoId(""), null);
  assert.equal(parseYouTubeVideoId(null), null);
  assert.equal(parseYouTubeVideoId("https://evil.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseYouTubeVideoId("https://notyoutube.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseYouTubeVideoId("https://youtube.com/watch?v=short"), null);
  assert.equal(parseYouTubeVideoId("javascript:alert(1)"), null);
  assert.equal(parseYouTubeVideoId("not a link"), null);
});

test("sanitizeYouTubeTracks deduplicates, clamps length, and caps at MAX_YT_TRACKS", () => {
  const raw = [];
  for (let i = 0; i < MAX_YT_TRACKS + 5; i += 1) {
    const id = String(i).padStart(11, "a");
    raw.push({ videoId: id, title: `Track ${i} `.repeat(20), subtitle: "Sub ".repeat(30) });
  }
  raw.push({ videoId: String(0).padStart(11, "a"), title: "Duplicate" });
  raw.push({ videoId: "bad", title: "Invalid" });

  const clean = sanitizeYouTubeTracks(raw);
  assert.equal(clean.length, MAX_YT_TRACKS);
  assert.equal(clean[0].id, `yt-${String(0).padStart(11, "a")}`);
  assert.equal(clean[0].source, "youtube");
  assert.ok(clean[0].title.length <= 100);
  assert.ok(clean[0].subtitle.length <= 80);
});

test("loadYouTubeTracks and saveYouTubeTracks round-trip cleanly and handle corrupt JSON", () => {
  const store = createMockStorage();
  const sample = [{ videoId: "dQw4w9WgXcQ", title: "Jingle Rock", subtitle: "YouTube · Channel" }];
  assert.equal(saveYouTubeTracks(sample, store), true);
  assert.ok(store.getItem(YT_TRACKS_STORAGE_KEY));

  const loaded = loadYouTubeTracks(store);
  assert.deepEqual(loaded, [
    {
      id: "yt-dQw4w9WgXcQ",
      videoId: "dQw4w9WgXcQ",
      title: "Jingle Rock",
      subtitle: "YouTube · Channel",
      source: "youtube",
    },
  ]);

  const corrupt = createMockStorage({ [YT_TRACKS_STORAGE_KEY]: "{broken" });
  assert.deepEqual(loadYouTubeTracks(corrupt), []);
});
