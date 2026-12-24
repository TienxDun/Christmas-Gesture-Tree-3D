// Soft music-box melody (Web Audio, no assets) used when the receiver opens the invitation.

import { noteToFreq } from "./musicPlaylist.js?v=defaults2";

const BEAT_SEC = 60 / 76;
const MASTER_VOLUME = 0.16;
const CYCLE_PAUSE_SEC = 0.9;

// "Silent Night" opening phrases — public domain, slow 3/4 lullaby.
const MELODY = [
  ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 2.5], ["R", 0.5],
  ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 2.5], ["R", 0.5],
  ["D5", 1.5], ["D5", 0.5], ["B4", 1], ["C5", 2.5], ["R", 0.5],
  ["C5", 1.5], ["C5", 0.5], ["G4", 1], ["E4", 2.5], ["R", 0.5],
];

export function createMusicBox() {
  let ctx = null;
  let master = null;
  let muted = false;
  let playing = false;
  let nodes = [];
  let loopTimer = null;
  let nextStart = 0;

  function ensureContext() {
    const Ctor = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOLUME;
      master.connect(ctx.destination);
    }
    return ctx;
  }

  function pluck(freq, startAt, durSec) {
    if (!freq || !ctx || !master) return;
    const decay = Math.max(1.1, durSec * 1.9);
    const voices = [
      { type: "sine", ratio: 1, gain: 0.72, decay },
      { type: "triangle", ratio: 2, gain: 0.16, decay: decay * 0.62 },
      { type: "sine", ratio: 4.02, gain: 0.05, decay: decay * 0.32 },
    ];
    for (const voice of voices) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = voice.type;
      osc.frequency.value = freq * voice.ratio;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(voice.gain, startAt + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + voice.decay);
      osc.connect(gain).connect(master);
      osc.start(startAt);
      osc.stop(startAt + voice.decay + 0.05);
      osc.onended = () => {
        nodes = nodes.filter((node) => node !== osc);
        try {
          gain.disconnect();
        } catch {
          // already disconnected
        }
      };
      nodes.push(osc);
    }
  }

  function scheduleCycle(startAt) {
    let cursor = startAt;
    for (const [note, beats] of MELODY) {
      const durSec = beats * BEAT_SEC;
      if (note !== "R") pluck(noteToFreq(note), cursor, durSec);
      cursor += durSec;
    }
    return cursor;
  }

  function scheduleNextCycle() {
    if (!playing || !ctx) return;
    const cycleStart = Math.max(ctx.currentTime + 0.08, nextStart);
    const end = scheduleCycle(cycleStart);
    nextStart = end + CYCLE_PAUSE_SEC;
    const waitMs = Math.max(600, (nextStart - ctx.currentTime - 1.6) * 1000);
    loopTimer = setTimeout(scheduleNextCycle, waitMs);
  }

  function play() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    if (playing) return;
    playing = true;
    clearTimeout(loopTimer);
    loopTimer = null;
    nextStart = audioCtx.currentTime + 0.12;
    scheduleNextCycle();
  }

  function stop() {
    playing = false;
    if (loopTimer !== null) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
    const active = nodes;
    nodes = [];
    for (const osc of active) {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    }
    nextStart = 0;
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime, 0.05);
    }
  }

  function dispose() {
    stop();
    if (ctx) {
      try {
        ctx.close();
      } catch {
        // ignore
      }
    }
    ctx = null;
    master = null;
  }

  return {
    play,
    stop,
    setMuted,
    isMuted: () => muted,
    dispose,
  };
}
