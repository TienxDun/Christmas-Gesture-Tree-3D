// Invitation stage audio: "Adeste Fideles Waltz" by Kevin MacLeod (incompetech.com), CC BY 4.0,
// trimmed and re-encoded; card-opening SFX (magic whoosh + celesta) mixed from CC0 Freesound samples (see README).

const MUSIC_URL = new URL("./assets/invite-music.mp3", import.meta.url).href;
const OPEN_URL = new URL("./assets/invite-open.mp3?v=ecard1", import.meta.url).href;
const MUSIC_VOLUME = 0.78;
const OPEN_VOLUME = 0.75;
const FADE_IN_SEC = 0.45;

export function createMusicBox() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let openGain = null;
  let audioEl = null;
  let mediaSource = null;
  let muted = false;
  let playing = false;
  let openBytes = null;
  let openBytesLoading = null;
  let openBuffer = null;
  let openSources = [];
  let openToken = 0;
  let openDone = null;

  function ensureContext() {
    const Ctor = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = MUSIC_VOLUME;
      musicGain.connect(master);
      openGain = ctx.createGain();
      openGain.gain.value = OPEN_VOLUME;
      openGain.connect(master);
    }
    return ctx;
  }

  function ensureAudioEl() {
    if (audioEl) return audioEl;
    if (typeof Audio === "undefined") return null;
    audioEl = new Audio(MUSIC_URL);
    audioEl.preload = "auto";
    audioEl.loop = true;
    return audioEl;
  }

  function connectMedia() {
    const el = ensureAudioEl();
    const audioCtx = ensureContext();
    if (!el || !audioCtx) return;
    if (!mediaSource) {
      try {
        mediaSource = audioCtx.createMediaElementSource(el);
        mediaSource.connect(musicGain);
      } catch {
        mediaSource = null;
      }
    }
  }

  function loadOpenBytes() {
    if (openBytes || openBytesLoading || typeof fetch !== "function") return openBytesLoading;
    openBytesLoading = fetch(OPEN_URL)
      .then((res) => {
        if (!res.ok) throw new Error("sfx");
        return res.arrayBuffer();
      })
      .then((bytes) => {
        openBytes = bytes;
        return bytes;
      })
      .catch(() => null)
      .finally(() => {
        openBytesLoading = null;
      });
    return openBytesLoading;
  }

  function prepare() {
    const el = ensureAudioEl();
    if (el && el.readyState === 0) {
      try {
        el.load();
      } catch {
        // ignore
      }
    }
    loadOpenBytes();
  }

  // iOS only lets the media element start playback inside the tap gesture; play it silently
  // for a moment so the later, delayed play() after the SFX is still allowed.
  function unlockMusic() {
    const el = ensureAudioEl();
    if (!el || playing) return;
    const audioCtx = ensureContext();
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      connectMedia();
      if (musicGain) {
        const now = audioCtx.currentTime;
        musicGain.gain.cancelScheduledValues(now);
        musicGain.gain.setValueAtTime(0.0001, now);
      }
    }
    const wasMuted = el.muted;
    el.muted = true;
    const release = () => {
      el.muted = wasMuted;
      if (playing) return;
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // ignore
      }
    };
    try {
      const started = el.play();
      if (started && typeof started.then === "function") {
        started.then(() => setTimeout(release, 40)).catch(() => {
          el.muted = wasMuted;
        });
      } else {
        setTimeout(release, 40);
      }
    } catch {
      el.muted = wasMuted;
    }
  }

  function finishOpen() {
    const done = openDone;
    openDone = null;
    openToken += 1;
    if (done) done();
  }

  function playOpen(onDone) {
    const audioCtx = ensureContext();
    openDone = typeof onDone === "function" ? onDone : null;
    openToken += 1;
    const token = openToken;
    unlockMusic();
    if (!audioCtx) {
      finishOpen();
      return;
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const startBuffer = (buffer) => {
      if (token !== openToken) return;
      if (!buffer || !ctx || ctx.state === "closed") {
        finishOpen();
        return;
      }
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(openGain);
        src.start();
        openSources.push(src);
        src.onended = () => {
          openSources = openSources.filter((node) => node !== src);
          if (token === openToken) finishOpen();
        };
      } catch {
        finishOpen();
      }
    };
    const decode = (bytes) => {
      if (!bytes || !ctx) return Promise.resolve(null);
      if (openBuffer) return Promise.resolve(openBuffer);
      return ctx
        .decodeAudioData(bytes.slice(0))
        .then((buffer) => {
          openBuffer = buffer;
          return buffer;
        })
        .catch(() => null);
    };
    if (openBuffer) {
      startBuffer(openBuffer);
      return;
    }
    if (openBytes) {
      decode(openBytes).then(startBuffer);
      return;
    }
    const pending = loadOpenBytes();
    if (!pending) {
      finishOpen();
      return;
    }
    pending.then(decode).then(startBuffer);
  }

  function play() {
    const el = ensureAudioEl();
    if (!el) return;
    const audioCtx = ensureContext();
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      connectMedia();
      if (musicGain) {
        const now = audioCtx.currentTime;
        musicGain.gain.cancelScheduledValues(now);
        musicGain.gain.setValueAtTime(0.0001, now);
        musicGain.gain.exponentialRampToValueAtTime(MUSIC_VOLUME, now + FADE_IN_SEC);
      }
    } else {
      el.volume = muted ? 0 : MUSIC_VOLUME;
    }
    el.muted = false;
    if (!playing) {
      try {
        el.currentTime = 0;
      } catch {
        // ignore
      }
    }
    playing = true;
    const started = el.play();
    if (started && typeof started.catch === "function") started.catch(() => {});
  }

  function stop() {
    playing = false;
    openToken += 1;
    openDone = null;
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.muted = false;
      } catch {
        // ignore
      }
    }
    if (ctx) {
      for (const src of openSources) {
        try {
          src.stop();
        } catch {
          // already stopped
        }
      }
      openSources = [];
      if (musicGain) {
        try {
          const now = ctx.currentTime;
          musicGain.gain.cancelScheduledValues(now);
          musicGain.gain.setValueAtTime(MUSIC_VOLUME, now);
        } catch {
          // ignore
        }
      }
    }
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
    }
    if (audioEl && !mediaSource) {
      audioEl.volume = muted ? 0 : MUSIC_VOLUME;
    }
  }

  function dispose() {
    stop();
    if (mediaSource) {
      try {
        mediaSource.disconnect();
      } catch {
        // ignore
      }
      mediaSource = null;
    }
    if (ctx) {
      try {
        ctx.close();
      } catch {
        // ignore
      }
    }
    ctx = null;
    master = null;
    musicGain = null;
    openGain = null;
    audioEl = null;
    openBytes = null;
    openBytesLoading = null;
    openBuffer = null;
  }

  return {
    prepare,
    play,
    playOpen,
    stop,
    setMuted,
    isMuted: () => muted,
    dispose,
  };
}
