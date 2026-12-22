import test from "node:test";
import assert from "node:assert/strict";
import { BUILTIN_TRACKS, noteToFreq, formatTrackTitle } from "../src/musicPlaylist.js";

test("noteToFreq converts standard pitches accurately and rejects rests or invalid inputs", () => {
  assert.equal(noteToFreq("A4"), 440);
  assert.ok(Math.abs(noteToFreq("C4") - 261.6256) < 0.01);
  assert.ok(Math.abs(noteToFreq("F#4") - 369.9944) < 0.01);
  assert.ok(Math.abs(noteToFreq("Bb2") - 116.5409) < 0.01);
  assert.equal(noteToFreq(null), null);
  assert.equal(noteToFreq("R"), null);
  assert.equal(noteToFreq(""), null);
  assert.equal(noteToFreq("H9"), null);
});

test("BUILTIN_TRACKS contains 6 upbeat Christmas tracks with playable frequencies", () => {
  assert.equal(BUILTIN_TRACKS.length, 6);

  const ids = new Set();
  for (const track of BUILTIN_TRACKS) {
    assert.ok(track.id && !ids.has(track.id), `Track id must be unique: ${track.id}`);
    ids.add(track.id);
    assert.ok(track.title.length > 0);
    assert.ok(track.bpm >= 130 && Number.isFinite(track.bpm), `Track ${track.id} should be upbeat (>=130 BPM)`);
    assert.ok(Array.isArray(track.steps) && track.steps.length >= 16);

    for (const step of track.steps) {
      assert.ok(step.beats > 0 && Number.isFinite(step.beats));
      if (step.note !== null && step.note !== undefined) {
        const freq = noteToFreq(step.note);
        assert.ok(freq && Number.isFinite(freq) && freq > 0, `Invalid note ${step.note} in ${track.id}`);
      }
      if (step.bass) {
        const bassFreq = noteToFreq(step.bass);
        assert.ok(bassFreq && Number.isFinite(bassFreq) && bassFreq > 0, `Invalid bass ${step.bass} in ${track.id}`);
      }
      if (Array.isArray(step.chord)) {
        for (const cNote of step.chord) {
          const cFreq = noteToFreq(cNote);
          assert.ok(cFreq && Number.isFinite(cFreq) && cFreq > 0, `Invalid chord note ${cNote} in ${track.id}`);
        }
      }
    }
  }
});

test("formatTrackTitle cleans audio extensions, separators, and extra whitespace", () => {
  assert.equal(formatTrackTitle("Snowman_-_Sia.mp3"), "Snowman Sia");
  assert.equal(formatTrackTitle("  Last__Christmas   (Remix).M4A "), "Last Christmas (Remix)");
  assert.equal(formatTrackTitle("my-winter_love.wav"), "my winter love");
  assert.equal(formatTrackTitle(".mp3"), "Bản nhạc");
});
