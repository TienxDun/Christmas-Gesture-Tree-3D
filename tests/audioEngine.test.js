import test from "node:test";
import assert from "node:assert/strict";
import { AudioEngine } from "../src/audioEngine.js";
import { BUILTIN_TRACKS, noteToFreq } from "../src/musicPlaylist.js";

function createMockAudioContext(initialState = "running") {
  const oscillators = [];
  const gains = [];
  let resolveResume;
  const resumePromise = new Promise((resolve) => {
    resolveResume = resolve;
  });

  function makeParam(initial = 0) {
    return {
      value: initial,
      setValueAtTime(v) {
        this.value = v;
      },
      exponentialRampToValueAtTime(v) {
        this.value = v;
      },
    };
  }

  class MockAudioContext {
    constructor() {
      this.state = initialState;
      this.currentTime = 1.0;
      this.destination = { connect() {}, disconnect() {} };
    }

    createGain() {
      const node = {
        gain: makeParam(1),
        connect() {},
        disconnect() {},
      };
      gains.push(node);
      return node;
    }

    createDelay() {
      return {
        delayTime: makeParam(0),
        connect() {},
        disconnect() {},
      };
    }

    createBiquadFilter() {
      return {
        type: "lowpass",
        frequency: makeParam(2000),
        connect() {},
        disconnect() {},
      };
    }

    createDynamicsCompressor() {
      return {
        threshold: makeParam(-24),
        knee: makeParam(30),
        ratio: makeParam(12),
        attack: makeParam(0.003),
        release: makeParam(0.25),
        connect() {},
        disconnect() {},
      };
    }

    createOscillator() {
      const osc = {
        type: "sine",
        frequency: makeParam(440),
        started: false,
        stopped: false,
        disconnected: false,
        onended: null,
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
          if (typeof this.onended === "function") this.onended();
        },
      };
      oscillators.push(osc);
      return osc;
    }

    resume() {
      return resumePromise.then(() => {
        this.state = "running";
      });
    }

    close() {
      this.state = "closed";
      return Promise.resolve();
    }
  }

  return {
    MockAudioContext,
    oscillators,
    gains,
    triggerResume() {
      resolveResume();
    },
  };
}

test("AudioEngine plays track 1, stops old voices on switch, and plays track 2 immediately", () => {
  const prevWindow = globalThis.window;
  const mock = createMockAudioContext("running");
  globalThis.window = { AudioContext: mock.MockAudioContext };

  const trackChanges = [];
  const engine = new AudioEngine({
    onTrackChange: (track, index) => trackChanges.push({ id: track.id, index }),
  });

  try {
    assert.equal(engine.playCurrent(), true);
    const firstOscCount = mock.oscillators.length;
    assert.ok(firstOscCount > 0, "Track 1 should start oscillators");
    const firstFreq = mock.oscillators[0].frequency.value;
    assert.ok(Math.abs(firstFreq - noteToFreq(BUILTIN_TRACKS[0].steps[0].note)) < 0.01);

    const oldOscs = mock.oscillators.slice();
    const firstToken = engine.playToken;

    engine.nextTrack(true);
    assert.ok(engine.playToken > firstToken, "playToken must increment on track switch");
    assert.ok(oldOscs.every((o) => o.stopped), "All previous track oscillators must stop immediately");

    const newOscs = mock.oscillators.slice(firstOscCount);
    assert.ok(newOscs.length > 0, "Track 2 should start new oscillators");
    assert.ok(Math.abs(newOscs[0].frequency.value - noteToFreq(BUILTIN_TRACKS[1].steps[0].note)) < 0.01);
    assert.equal(trackChanges.length, 2, "Should not fire duplicate onTrackChange on autoPlay switch");

    engine.stopMusic();
    assert.ok(newOscs.every((o) => o.stopped), "stopMusic must stop all active oscillators");
  } finally {
    engine.dispose();
    globalThis.window = prevWindow;
  }
});

test("AudioEngine waits for suspended AudioContext.resume() before scheduling first note", async () => {
  const prevWindow = globalThis.window;
  const mock = createMockAudioContext("suspended");
  globalThis.window = { AudioContext: mock.MockAudioContext };

  const engine = new AudioEngine();
  try {
    engine.playCurrent();
    assert.equal(mock.oscillators.length, 0, "Must wait until AudioContext is running");

    mock.triggerResume();
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.ok(mock.oscillators.length > 0, "First note should play right after resume resolves");
    assert.ok(Math.abs(mock.oscillators[0].frequency.value - noteToFreq(BUILTIN_TRACKS[0].steps[0].note)) < 0.01);

    engine.setVolume(0.5);
    assert.ok(Math.abs(engine.masterGain.gain.value - 0.78 * 0.5) < 1e-6);
  } finally {
    engine.dispose();
    globalThis.window = prevWindow;
  }
});

test("AudioEngine adds, deduplicates, switches, syncs volume, handles ENDED, and removes YouTube tracks", () => {
  const prevWindow = globalThis.window;
  const mock = createMockAudioContext("running");
  globalThis.window = { AudioContext: mock.MockAudioContext };

  const ytCalls = [];
  const metaUpdates = [];
  const errors = [];
  const ytAdapter = {
    loadAndPlay(id) {
      ytCalls.push({ action: "play", id });
    },
    pause() {
      ytCalls.push({ action: "pause" });
    },
    setVolume(pct) {
      ytCalls.push({ action: "volume", pct });
    },
    getTitle() {
      return "Live YT Title";
    },
  };

  const engine = new AudioEngine({
    youtubeAdapter: ytAdapter,
    onTrackMetaUpdate: (track) => metaUpdates.push(track.title),
    onError: (msg) => errors.push(msg),
  });

  try {
    const baseCount = engine.getTracks().length;
    const first = engine.addYouTubeTrack({ videoId: "dQw4w9WgXcQ", title: "YouTube · dQw4w9WgXcQ", subtitle: "YouTube" });
    assert.equal(first.added, true);
    assert.equal(first.index, baseCount);

    const dup = engine.addYouTubeTrack({ videoId: "dQw4w9WgXcQ", title: "Dup" });
    assert.equal(dup.added, false);
    assert.equal(dup.index, baseCount);

    const invalid = engine.addYouTubeTrack({ videoId: "bad" });
    assert.equal(invalid.added, false);
    assert.equal(invalid.index, -1);

    engine.setVolume(0.4);
    engine.selectTrack(baseCount, true);
    assert.equal(engine.isPlaying, true);
    assert.ok(ytCalls.some((c) => c.action === "play" && c.id === "dQw4w9WgXcQ"));
    assert.ok(ytCalls.some((c) => c.action === "volume" && c.pct === 40));

    engine._handleYouTubeStateChange(1); // PLAYING fills placeholder title
    assert.equal(metaUpdates[0], "Live YT Title");

    engine._handleYouTubeStateChange(0); // ENDED advances to next track (wraps to synth 0)
    assert.equal(engine.currentIndex, 0);
    assert.ok(ytCalls.some((c) => c.action === "pause"));

    // Cannot remove built-in synth track
    assert.equal(engine.removeTrack(0), null);

    // Can remove YouTube track
    const removed = engine.removeTrack(baseCount);
    assert.equal(removed?.id, "yt-dQw4w9WgXcQ");
    assert.equal(engine.getTracks().length, baseCount);

    // Error handling stops playback cleanly when active track is YouTube
    engine.addYouTubeTrack({ videoId: "9bZkp7q19f0", title: "Test YT" });
    engine.selectTrack(baseCount, true);
    engine._handleYouTubeError(150);
    assert.equal(engine.isPlaying, false);
    assert.match(errors[0], /không cho phép phát nhúng/i);
  } finally {
    engine.dispose();
    globalThis.window = prevWindow;
  }
});
