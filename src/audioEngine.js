// Web Audio API music-box playlist synthesizer + local audio file + YouTube IFrame player
import { BUILTIN_TRACKS, noteToFreq, formatTrackTitle } from "./musicPlaylist.js?v=defaults2";
import { isValidYouTubeId, sanitizeYouTubeTracks } from "./youtubeUtils.js?v=yt1";

const AUDIO_EXT_RE = /\.(mp3|wav|m4a|ogg|flac|aac)$/i;
const MASTER_GAIN_SCALE = 0.78;
const YT_API_SCRIPT_SRC = "https://www.youtube.com/iframe_api";
const YT_STATE_ENDED = 0;
const YT_STATE_PLAYING = 1;

function loadYouTubeIframeApi() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("YouTube IFrame API requires a browser environment."));
  }
  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(window.YT);
  }
  if (window.__ytIframeApiReadyPromise) {
    return window.__ytIframeApiReadyPromise;
  }

  window.__ytIframeApiReadyPromise = new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.__ytIframeApiReadyPromise = null;
      reject(new Error("Hết thời gian tải trình phát YouTube."));
    }, 12000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") {
        try {
          prevReady();
        } catch {
          // Ignore previous callback error
        }
      }
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      resolve(window.YT);
    };

    const existing = document.querySelector(`script[src="${YT_API_SCRIPT_SRC}"]`);
    if (!existing) {
      const script = document.createElement("script");
      script.src = YT_API_SCRIPT_SRC;
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        window.__ytIframeApiReadyPromise = null;
        reject(new Error("Không thể tải YouTube IFrame API."));
      };
      document.head.appendChild(script);
    }
  });

  return window.__ytIframeApiReadyPromise;
}

export class AudioEngine {
  constructor(options = {}) {
    this.onTrackChange = options.onTrackChange || (() => {});
    this.onPlayStateChange = options.onPlayStateChange || (() => {});
    this.onTrackMetaUpdate = options.onTrackMetaUpdate || (() => {});
    this.onError = options.onError || (() => {});
    this.youtubeHostId = options.youtubeHostId || "yt-audio-host";
    this.youtubeAdapter = options.youtubeAdapter || null;

    this.tracks = BUILTIN_TRACKS.map((track) => ({ ...track, source: "synth" }));
    this.currentIndex = 0;

    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.musicBus = null;
    this.audioEl = null;
    this.ytPlayer = null;
    this.ytPlayerReady = false;
    this.ytPlayerPromise = null;
    this.ytActiveVideoId = null;
    this.objectUrls = [];
    this.activeVoices = new Set();

    this.isPlaying = false;
    this.volume = 0.72;
    this.sfxEnabled = options.sfxEnabled !== false;
    this.playToken = 0;
    this.stepIndex = 0;
    this.loopCount = 0;
    this.timerId = null;
  }

  getTracks() {
    return this.tracks.slice();
  }

  getCurrentTrack() {
    return this.tracks[this.currentIndex] || null;
  }

  _buildMusicBus() {
    if (!this.ctx || !this.masterGain) return;

    if (this.musicBus) {
      try {
        this.musicBus.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    }

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 1.0;
    this.musicBus.connect(this.masterGain);
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = MASTER_GAIN_SCALE * this.volume;

      if (typeof this.ctx.createDynamicsCompressor === "function") {
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.12;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      } else {
        this.masterGain.connect(this.ctx.destination);
      }

      this._buildMusicBus();
    }
    return this.ctx;
  }

  _ensureAudioElement() {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = "auto";
      this.audioEl.volume = this.volume;
      this.audioEl.addEventListener("ended", () => {
        if (this.isPlaying) {
          this.nextTrack(true);
        }
      });
    }
    return this.audioEl;
  }

  _stopSynthVoices() {
    this.activeVoices.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // Ignore oscillators that have already stopped
      }
      try {
        osc.disconnect();
      } catch {
        // Ignore already-disconnected oscillators
      }
    });
    this.activeVoices.clear();

    if (this.ctx && this.masterGain) {
      this._buildMusicBus();
    }
  }

  _playBell(freq, duration = 1.8, volume = 0.22, whenOffset = 0) {
    if (!this.ctx || !this.musicBus || !Number.isFinite(freq)) return;
    const now = this.ctx.currentTime + whenOffset;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);

    // Subtle harmonic overtone for celesta/music-box timbre
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.22, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.musicBus);

    this.activeVoices.add(osc1);
    this.activeVoices.add(osc2);
    osc1.onended = () => {
      this.activeVoices.delete(osc1);
      try {
        osc1.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };
    osc2.onended = () => {
      this.activeVoices.delete(osc2);
      try {
        osc2.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  _clearSynthTimer() {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  _stopFilePlayback() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  _stopYouTubePlayback() {
    if (this.youtubeAdapter) {
      try {
        this.youtubeAdapter.pause();
      } catch {
        // Ignore adapter pause errors
      }
      return;
    }
    if (this.ytPlayer && this.ytPlayerReady && typeof this.ytPlayer.pauseVideo === "function") {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // Ignore YouTube pause errors
      }
    }
  }

  _handleYouTubeStateChange(state) {
    if (state === YT_STATE_ENDED) {
      const track = this.getCurrentTrack();
      if (this.isPlaying && track && track.source === "youtube") {
        this.nextTrack(true);
      }
      return;
    }
    if (state === YT_STATE_PLAYING) {
      const track = this.getCurrentTrack();
      if (!track || track.source !== "youtube") return;
      const placeholder = `YouTube · ${track.videoId}`;
      if (track.title !== placeholder) return;
      let liveTitle = "";
      try {
        liveTitle = this.youtubeAdapter
          ? String(this.youtubeAdapter.getTitle?.() || "").trim()
          : String(this.ytPlayer?.getVideoData?.()?.title || "").trim();
      } catch {
        liveTitle = "";
      }
      if (liveTitle) {
        track.title = liveTitle.slice(0, 100);
        this.onTrackMetaUpdate(track, this.currentIndex);
      }
    }
  }

  _handleYouTubeError(code) {
    const track = this.getCurrentTrack();
    if (!track || track.source !== "youtube") return;
    let message = "Không thể phát video YouTube này.";
    if (code === 101 || code === 150) {
      message = "Video YouTube này không cho phép phát nhúng ngoài YouTube.";
    } else if (code === 100) {
      message = "Video YouTube không tồn tại hoặc ở chế độ riêng tư.";
    }
    this.stopMusic();
    this.onError(message);
  }

  _ensureYouTubePlayer() {
    if (this.ytPlayer && this.ytPlayerReady) {
      return Promise.resolve(this.ytPlayer);
    }
    if (this.ytPlayerPromise) {
      return this.ytPlayerPromise;
    }

    this.ytPlayerPromise = loadYouTubeIframeApi()
      .then((YT) => {
        if (typeof document === "undefined") {
          throw new Error("Thiếu vùng phát YouTube.");
        }
        let host = document.getElementById(this.youtubeHostId);
        if (!host) {
          host = document.createElement("div");
          host.id = this.youtubeHostId;
          host.className = "yt-audio-host";
          host.setAttribute("aria-hidden", "true");
          document.body.appendChild(host);
        }

        const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : undefined;
        const playerVars = {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
        };
        if (origin && origin !== "null") {
          playerVars.origin = origin;
        }

        return new Promise((resolve, reject) => {
          let settled = false;
          const fail = (err) => {
            if (settled) return;
            settled = true;
            this.ytPlayerPromise = null;
            reject(err);
          };

          try {
            this.ytPlayer = new YT.Player(host, {
              width: "200",
              height: "200",
              playerVars,
              events: {
                onReady: () => {
                  if (settled) return;
                  settled = true;
                  this.ytPlayerReady = true;
                  try {
                    this.ytPlayer.setVolume(Math.round(this.volume * 100));
                  } catch {
                    // Ignore initial volume errors
                  }
                  resolve(this.ytPlayer);
                },
                onStateChange: (event) => {
                  this._handleYouTubeStateChange(event?.data);
                },
                onError: (event) => {
                  this._handleYouTubeError(event?.data);
                },
              },
            });
          } catch (err) {
            fail(err);
          }
        });
      })
      .catch((err) => {
        this.ytPlayerPromise = null;
        throw err;
      });

    return this.ytPlayerPromise;
  }

  _playYouTube(track, token) {
    const volumePct = Math.round(this.volume * 100);
    if (this.youtubeAdapter) {
      try {
        this.youtubeAdapter.setVolume?.(volumePct);
        this.youtubeAdapter.loadAndPlay(track.videoId);
        this.ytActiveVideoId = track.videoId;
      } catch {
        if (this.isPlaying && token === this.playToken) {
          this.stopMusic();
          this.onError("Không thể phát video YouTube này.");
        }
      }
      return;
    }

    this._ensureYouTubePlayer()
      .then((player) => {
        if (!this.isPlaying || token !== this.playToken) return;
        const current = this.getCurrentTrack();
        if (!current || current.source !== "youtube" || current.videoId !== track.videoId) return;
        try {
          if (typeof player.setVolume === "function") {
            player.setVolume(Math.round(this.volume * 100));
          }
          if (typeof player.loadVideoById === "function") {
            player.loadVideoById(track.videoId);
          }
          this.ytActiveVideoId = track.videoId;
        } catch {
          if (this.isPlaying && token === this.playToken) {
            this.stopMusic();
            this.onError("Không thể phát video YouTube này.");
          }
        }
      })
      .catch(() => {
        if (this.isPlaying && token === this.playToken) {
          this.stopMusic();
          this.onError("Không thể kết nối trình phát YouTube. Vui lòng kiểm tra mạng.");
        }
      });
  }

  toggleMusic() {
    if (this.isPlaying) {
      this.stopMusic();
      return false;
    }
    return this.playCurrent();
  }

  playCurrent() {
    const track = this.getCurrentTrack();
    if (!track) return false;

    const token = ++this.playToken;
    this._clearSynthTimer();
    this._stopSynthVoices();
    this._stopFilePlayback();
    this._stopYouTubePlayback();

    this.isPlaying = true;
    this.stepIndex = 0;
    this.loopCount = 0;

    if (track.source === "file") {
      const el = this._ensureAudioElement();
      if (el.src !== track.url) {
        el.src = track.url;
      }
      el.currentTime = 0;
      el.volume = this.volume;
      el.play().catch(() => {
        if (this.isPlaying && token === this.playToken) {
          this.stopMusic();
        }
      });
    } else if (track.source === "youtube") {
      this._playYouTube(track, token);
    } else {
      const ctx = this._ensureContext();
      if (!ctx) {
        this.isPlaying = false;
        this.onPlayStateChange(false);
        return false;
      }

      if (ctx.state === "running") {
        this._scheduleStep(token);
      } else {
        Promise.resolve(ctx.resume())
          .then(() => {
            if (this.isPlaying && token === this.playToken) {
              this._scheduleStep(token);
            }
          })
          .catch(() => {
            if (this.isPlaying && token === this.playToken) {
              this.stopMusic();
            }
          });
      }
    }

    this.onTrackChange(track, this.currentIndex);
    this.onPlayStateChange(true);
    return true;
  }

  _playSleighBell(volume = 0.032) {
    if (!this.ctx || !this.musicBus || typeof this.ctx.createOscillator !== "function") return;
    const now = this.ctx.currentTime;
    const freqs = [3520, 4698.64];
    for (let i = 0; i < freqs.length; i += 1) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freqs[i], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume * (i === 0 ? 1 : 0.65), now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.musicBus);
      this.activeVoices.add(osc);
      osc.onended = () => {
        this.activeVoices.delete(osc);
        try {
          osc.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  _scheduleStep(token) {
    if (!this.isPlaying || token !== this.playToken) return;
    const track = this.getCurrentTrack();
    if (!track || track.source !== "synth" || !track.steps.length) return;

    const step = track.steps[this.stepIndex];
    const beatMs = 60000 / track.bpm;
    const durationSec = Math.min(1.6, Math.max(0.28, ((step.beats * beatMs) / 1000) * 1.15));

    const melodyFreq = noteToFreq(step.note);
    if (melodyFreq) {
      this._playBell(melodyFreq, durationSec, 0.26);
    }

    const bassFreq = noteToFreq(step.bass);
    if (bassFreq) {
      this._playBell(bassFreq, Math.min(2.0, Math.max(0.85, durationSec * 1.15)), 0.15);
      this._playSleighBell(0.032);
    }

    if (Array.isArray(step.chord)) {
      step.chord.forEach((chordNote, idx) => {
        const chordFreq = noteToFreq(chordNote);
        if (chordFreq) {
          this._playBell(chordFreq, Math.min(1.6, Math.max(0.7, durationSec * 1.0)), 0.095, idx * 0.018);
        }
      });
    }

    this.stepIndex += 1;
    if (this.stepIndex >= track.steps.length) {
      this.stepIndex = 0;
      this.loopCount += 1;
      if (this.tracks.length > 1 && this.loopCount >= (track.loopsBeforeNext || 1)) {
        this.timerId = setTimeout(() => {
          if (this.isPlaying && token === this.playToken) {
            this.nextTrack(true);
          }
        }, Math.max(160, step.beats * beatMs));
        return;
      }
    }

    this.timerId = setTimeout(() => {
      if (this.isPlaying && token === this.playToken) {
        this._scheduleStep(token);
      }
    }, Math.max(140, step.beats * beatMs));
  }

  stopMusic() {
    this.playToken += 1;
    this.isPlaying = false;
    this._clearSynthTimer();
    this._stopSynthVoices();
    this._stopFilePlayback();
    this._stopYouTubePlayback();
    this.onPlayStateChange(false);
  }

  selectTrack(index, autoPlay = true) {
    if (this.tracks.length === 0) return null;
    const normalized = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
    this.currentIndex = normalized;
    this.stepIndex = 0;
    this.loopCount = 0;

    if (autoPlay || this.isPlaying) {
      this.playCurrent();
      return this.getCurrentTrack();
    }

    const track = this.getCurrentTrack();
    this.onTrackChange(track, this.currentIndex);
    return track;
  }

  nextTrack(autoPlay = true) {
    return this.selectTrack(this.currentIndex + 1, autoPlay);
  }

  prevTrack(autoPlay = true) {
    return this.selectTrack(this.currentIndex - 1, autoPlay);
  }

  addLocalFiles(files) {
    const fileList = Array.from(files || []).filter(
      (file) => file && (file.type?.startsWith("audio/") || AUDIO_EXT_RE.test(file.name || ""))
    );
    if (fileList.length === 0) {
      return { addedCount: 0, firstAddedIndex: -1 };
    }

    const firstAddedIndex = this.tracks.length;
    fileList.forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      this.objectUrls.push(url);
      this.tracks.push({
        id: `local-${Date.now()}-${idx}`,
        title: formatTrackTitle(file.name),
        subtitle: "Nhạc từ máy của bạn",
        source: "file",
        url,
      });
    });

    return { addedCount: fileList.length, firstAddedIndex };
  }

  setYouTubeTracks(tracks) {
    const clean = sanitizeYouTubeTracks(tracks);
    const existingIds = new Set(
      this.tracks.filter((t) => t.source === "youtube").map((t) => t.videoId)
    );
    clean.forEach((track) => {
      if (existingIds.has(track.videoId)) return;
      existingIds.add(track.videoId);
      this.tracks.push({ ...track });
    });
    return this.getYouTubeTracks();
  }

  getYouTubeTracks() {
    return this.tracks
      .filter((t) => t.source === "youtube")
      .map(({ id, videoId, title, subtitle, source }) => ({ id, videoId, title, subtitle, source }));
  }

  addYouTubeTrack({ videoId, title, subtitle }) {
    if (!isValidYouTubeId(videoId)) {
      return { added: false, index: -1, track: null };
    }
    const existingIdx = this.tracks.findIndex(
      (t) => t.source === "youtube" && t.videoId === videoId
    );
    if (existingIdx >= 0) {
      return { added: false, index: existingIdx, track: this.tracks[existingIdx] };
    }
    const cleanTitle = String(title || "").trim().slice(0, 100) || `YouTube · ${videoId}`;
    const cleanSub = String(subtitle || "").trim().slice(0, 80) || "YouTube";
    const track = {
      id: `yt-${videoId}`,
      videoId,
      title: cleanTitle,
      subtitle: cleanSub,
      source: "youtube",
    };
    this.tracks.push(track);
    return { added: true, index: this.tracks.length - 1, track };
  }

  removeTrack(index) {
    if (index < 0 || index >= this.tracks.length) return null;
    const target = this.tracks[index];
    if (!target || (target.source !== "youtube" && target.source !== "file")) {
      return null;
    }

    const wasCurrent = index === this.currentIndex;
    if (wasCurrent && this.isPlaying) {
      this.stopMusic();
    }

    this.tracks.splice(index, 1);

    if (target.source === "file" && target.url) {
      const urlIdx = this.objectUrls.indexOf(target.url);
      if (urlIdx >= 0) {
        this.objectUrls.splice(urlIdx, 1);
      }
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        try {
          URL.revokeObjectURL(target.url);
        } catch {
          // Ignore revoke errors
        }
      }
    }

    if (index < this.currentIndex) {
      this.currentIndex -= 1;
    } else if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = Math.max(0, this.tracks.length - 1);
    }

    if (wasCurrent) {
      this.stepIndex = 0;
      this.loopCount = 0;
      const nextTrack = this.getCurrentTrack();
      if (nextTrack) {
        this.onTrackChange(nextTrack, this.currentIndex);
      }
    }

    return target;
  }

  setVolume(value) {
    const clamped = Math.max(0, Math.min(1, Number(value)));
    if (!Number.isFinite(clamped)) return;
    this.volume = clamped;
    if (this.masterGain) {
      this.masterGain.gain.value = MASTER_GAIN_SCALE * this.volume;
    }
    if (this.audioEl) {
      this.audioEl.volume = this.volume;
    }
    const ytVol = Math.round(this.volume * 100);
    if (this.youtubeAdapter) {
      try {
        this.youtubeAdapter.setVolume?.(ytVol);
      } catch {
        // Ignore adapter volume errors
      }
    } else if (this.ytPlayer && this.ytPlayerReady && typeof this.ytPlayer.setVolume === "function") {
      try {
        this.ytPlayer.setVolume(ytVol);
      } catch {
        // Ignore YouTube volume errors
      }
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    return this.sfxEnabled;
  }

  toggleSfx() {
    return this.setSfxEnabled(!this.sfxEnabled);
  }

  playChime(type = "open") {
    if (!this.sfxEnabled) return;
    if (!this.ctx || this.ctx.state !== "running" || !this.isPlaying) return;
    const track = this.getCurrentTrack();
    if (track && (track.source === "file" || track.source === "youtube")) return;

    switch (type) {
      case "open":
        this._playBell(783.99, 1.1, 0.14, 0);
        this._playBell(1046.5, 1.3, 0.12, 0.08);
        break;
      case "close":
        this._playBell(659.25, 0.9, 0.12, 0);
        this._playBell(523.25, 1.1, 0.1, 0.07);
        break;
      case "theme":
        this._playBell(523.25, 1.0, 0.12, 0);
        this._playBell(659.25, 1.0, 0.12, 0.06);
        this._playBell(783.99, 1.3, 0.13, 0.12);
        break;
      case "morph":
        this._playBell(587.33, 1.2, 0.12, 0);
        this._playBell(880.0, 1.4, 0.12, 0.09);
        this._playBell(1174.66, 1.6, 0.11, 0.18);
        break;
      default:
        break;
    }
  }

  dispose() {
    this.stopMusic();
    if (this.audioEl) {
      this.audioEl.src = "";
      this.audioEl = null;
    }
    if (this.ytPlayer && typeof this.ytPlayer.destroy === "function") {
      try {
        this.ytPlayer.destroy();
      } catch {
        // Ignore destroy errors
      }
    }
    this.ytPlayer = null;
    this.ytPlayerReady = false;
    this.ytPlayerPromise = null;
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls = [];
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
