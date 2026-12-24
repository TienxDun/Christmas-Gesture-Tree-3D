import { TreeScene } from "./treeScene.js?v=build2";
import { AudioEngine } from "./audioEngine.js?v=yt1";
import { DEFAULT_MEMORIES, loadImageFile } from "./photoGenerator.js?v=album1";
import {
  buildVisibleMemories,
  dataUrlToImage,
  loadSavedAlbum,
  saveAlbumState,
  clearSavedAlbum,
} from "./memoryStore.js?v=album2";
import { AlbumModal } from "./albumModal.js?v=share5";
import {
  decodeSharePayload,
  parseShareTokenFromHash,
  parseShareCodeFromHash,
  buildShortShareLink,
} from "./shareCodec.js?v=share8";
import {
  uploadShareAlbum,
  createShareAlbum,
  fetchShareRecord,
  loadSharedImage,
  memoryFromSharePayload,
} from "./photoShare.js?v=share8";
import { ShareDialog } from "./shareDialog.js?v=share6";
import { SHARE_UPLOAD_ENDPOINT } from "./shareConfig.js?v=share5";
import { InviteComposer } from "./inviteComposer.js?v=inv11";
import { InviteExperience } from "./inviteExperience.js?v=inv14";
import { refreshIcons, setIcon } from "./icons.js?v=lucide1";
import { initLiquidGlass } from "./liquidGlass.js?v=lg1";
import { initOrientationGuard } from "./orientationGuard.js?v=orient2";
import { initPageTransition } from "./pageTransition.js?v=pt3";
import { loadSettings, saveSettings, hasSavedQualityPreference } from "./settingsStore.js?v=perf1";
import { detectDefaultQuality, readBrowserHardwareEnv } from "./perfConfig.js?v=perf2";
import {
  normalizeVideoInputs,
  shouldShowCameraPicker,
  resolveCameraSelection,
  getNextCameraId,
} from "./cameraDevices.js?v=cam1";
import {
  parseYouTubeVideoId,
  loadYouTubeTracks,
  saveYouTubeTracks,
  fetchYouTubeMeta,
} from "./youtubeUtils.js?v=yt1";
import { THEME_ORDER, THEMES } from "./themes.js?v=perf1";
import { NEBULA_LAYOUTS } from "./nebulaLayouts.js?v=heart2";

// Safari iOS bỏ qua user-scalable=no trong viewport nên phải chặn pinch-zoom bằng gesture events
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());

const container = document.getElementById("canvas-container");
const styleLabel = document.getElementById("active-style-label");
const styleButtons = Array.from(document.querySelectorAll(".style-chip"));
const nebulaButtons = Array.from(document.querySelectorAll(".nebula-chip"));

const btnCamera = document.getElementById("btn-camera");
const btnFullscreen = document.getElementById("btn-fullscreen");
const btnMenu = document.getElementById("btn-menu");
const btnMenuClose = document.getElementById("btn-menu-close");
const controlDrawer = document.getElementById("control-drawer");
const drawerBody = controlDrawer.querySelector(".drawer-body");
const drawerTabs = Array.from(document.querySelectorAll(".drawer-tab"));
const drawerPanels = Array.from(document.querySelectorAll(".drawer-panel"));
const tabDotMusic = document.getElementById("tab-dot-music");
const tabDotCamera = document.getElementById("tab-dot-camera");

const btnAlbum = document.getElementById("btn-album");
const albumModalEl = document.getElementById("album-modal");
const shareModalEl = document.getElementById("share-modal");
const inviteModalEl = document.getElementById("invite-modal");
const inviteStageEl = document.getElementById("invite-stage");
const shareBannerEl = document.getElementById("share-banner");
const shareBannerTextEl = document.getElementById("share-banner-text");
const btnShareExit = document.getElementById("btn-share-exit");
const btnShareReopen = document.getElementById("btn-share-reopen");
const btnShareTree = document.getElementById("btn-share-tree");
const btnMode = document.getElementById("btn-mode");
const btnCarousel = document.getElementById("btn-carousel");
const btnMusic = document.getElementById("btn-music");
const qualityButtons = Array.from(document.querySelectorAll(".quality-segment [data-quality]"));
const btnSfx = document.getElementById("btn-sfx");
const sfxGlyph = document.getElementById("sfx-glyph");

const playlistNowTitle = document.getElementById("playlist-now-title");
const playlistNowSub = document.getElementById("playlist-now-sub");
const btnPrevTrack = document.getElementById("btn-prev-track");
const btnPlayTrack = document.getElementById("btn-play-track");
const btnNextTrack = document.getElementById("btn-next-track");
const btnAddMusic = document.getElementById("btn-add-music");
const musicFileInput = document.getElementById("music-file-input");
const youtubeAddForm = document.getElementById("youtube-add-form");
const youtubeUrlInput = document.getElementById("youtube-url-input");
const btnAddYoutube = document.getElementById("btn-add-youtube");
const playlistList = document.getElementById("playlist-list");
const musicVolumeInput = document.getElementById("music-volume");
const musicVolumeLabel = document.getElementById("music-volume-label");

const photoControls = document.getElementById("photo-controls");
const photoTitle = document.getElementById("photo-title");
const photoDate = document.getElementById("photo-date");
const btnPrevPhoto = document.getElementById("btn-prev-photo");
const btnNextPhoto = document.getElementById("btn-next-photo");
const btnFlipPhoto = document.getElementById("btn-flip-photo");
const btnEditPhoto = document.getElementById("btn-edit-photo");
const btnClosePhoto = document.getElementById("btn-close-photo");

const cameraPip = document.getElementById("camera-pip");
const cameraPickerRow = document.getElementById("camera-picker-row");
const cameraSelect = document.getElementById("camera-select");
const btnSwitchCamera = document.getElementById("btn-switch-camera");
const videoEl = document.getElementById("webcam");
const handOverlay = document.getElementById("hand-overlay");
const gesturePill = document.getElementById("gesture-pill");
const gestureHudItems = Array.from(document.querySelectorAll(".gesture-hud-item"));
const toastRegion = document.getElementById("toast-region");
const orientationGuardEl = document.getElementById("orientation-guard");

const orientationGuard = initOrientationGuard({
  overlayEl: orientationGuardEl,
  onChange: (blocked) => {
    if (!blocked) {
      syncMenuSceneOffset();
    }
  },
});

function setActiveGesture(gestureKey, progress = 0) {
  gestureHudItems.forEach((item) => {
    const active = item.dataset.gesture === gestureKey;
    item.classList.toggle("is-active", active);
    item.style.setProperty("--gesture-progress", active ? String(Math.max(0, Math.min(1, progress))) : "0");
  });
}

function syncMenuSceneOffset() {
  if (typeof treeScene === "undefined") return;
  let inset = 0;
  if (!controlDrawer.hidden) {
    const rect = controlDrawer.getBoundingClientRect();
    if (rect.width > 0 && rect.left > window.innerWidth * 0.28) {
      inset = Math.max(0, window.innerWidth - rect.left);
    }
  }
  treeScene.setRightPanelInset(inset);
}

function toggleMenu(force) {
  const nextOpen = typeof force === "boolean" ? force : controlDrawer.hidden;
  controlDrawer.hidden = !nextOpen;
  btnMenu.setAttribute("aria-expanded", String(nextOpen));
  document.body.classList.toggle("is-menu-open", nextOpen);
  if (nextOpen) drawerBody.scrollTop = 0;
  syncMenuSceneOffset();
}

let userSettings = loadSettings();

function persistSettings(patch) {
  userSettings = { ...userSettings, ...patch };
  saveSettings(userSettings);
}

function setDrawerTab(tabId, persist = true) {
  drawerTabs.forEach((tab) => {
    const active = tab.dataset.tab === tabId;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  drawerPanels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== tabId;
  });
  drawerBody.scrollTop = 0;
  if (persist) {
    persistSettings({ drawerTab: tabId });
  }
}

drawerTabs.forEach((tab) => {
  tab.addEventListener("click", () => setDrawerTab(tab.dataset.tab));
});

btnMenu.addEventListener("click", () => toggleMenu());
btnMenuClose.addEventListener("click", () => toggleMenu(false));

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenUi() {
  if (!btnFullscreen) return;
  const active = isFullscreenActive();
  btnFullscreen.setAttribute("aria-pressed", String(active));
  btnFullscreen.setAttribute("aria-label", active ? "Thoát toàn màn hình" : "Toàn màn hình");
  btnFullscreen.setAttribute("title", active ? "Thoát toàn màn hình (Esc)" : "Bật toàn màn hình");
  setIcon(btnFullscreen.querySelector(".btn-icon"), active ? "minimize" : "maximize");
}

if (btnFullscreen) {
  btnFullscreen.addEventListener("click", async () => {
    try {
      if (isFullscreenActive()) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } else {
        const root = document.documentElement;
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          root.webkitRequestFullscreen();
        } else {
          showToast("Trình duyệt không hỗ trợ chế độ toàn màn hình.");
        }
      }
    } catch {
      showToast("Không thể chuyển sang chế độ toàn màn hình.");
    }
  });
  document.addEventListener("fullscreenchange", syncFullscreenUi);
  document.addEventListener("webkitfullscreenchange", syncFullscreenUi);
  syncFullscreenUi();
}
window.addEventListener("resize", syncMenuSceneOffset);

let toastTimer = null;
function showToast(message, action = null) {
  toastRegion.innerHTML = "";
  const el = document.createElement("div");
  el.className = "toast";
  const textSpan = document.createElement("span");
  textSpan.textContent = message;
  el.appendChild(textSpan);

  if (action && action.label && typeof action.onClick === "function") {
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "toast-action-btn";
    actionBtn.textContent = action.label;
    actionBtn.addEventListener("click", () => {
      clearTimeout(toastTimer);
      el.remove();
      action.onClick();
    });
    el.appendChild(actionBtn);
  }

  toastRegion.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.remove();
  }, action ? 5000 : 3000);
}

function updateQualityButton(qualityMode) {
  const isEco = qualityMode === "eco";
  document.body.classList.toggle("is-eco", isEco);
  qualityButtons.forEach((btn) => {
    const active = btn.dataset.quality === qualityMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function syncMusicUi(playing) {
  if (btnMusic) {
    btnMusic.setAttribute("aria-pressed", String(playing));
    btnMusic.querySelector(".btn-text").textContent = playing ? "Tắt nhạc" : "Nhạc";
  }
  if (tabDotMusic) {
    tabDotMusic.hidden = !playing;
  }
  btnPlayTrack.setAttribute("aria-pressed", String(playing));
  setIcon(btnPlayTrack, playing ? "pause" : "play");
  btnPlayTrack.setAttribute("aria-label", playing ? "Tạm dừng nhạc" : "Phát nhạc");
}

function getTrackBadge(track, isActive, isPlaying) {
  if (isActive) return isPlaying ? "♪" : "•";
  if (track.source === "youtube") return "YT";
  if (track.source === "file") return "MP3";
  return "";
}

function updateNowPlaying(track, index) {
  if (!track) return;
  playlistNowTitle.textContent = track.title;
  playlistNowSub.textContent =
    track.subtitle ||
    (track.source === "youtube"
      ? "YouTube"
      : track.source === "file"
        ? "Nhạc từ máy của bạn"
        : "Hộp nhạc Giáng sinh");
  const items = playlistList.querySelectorAll(".playlist-item");
  items.forEach((item, idx) => {
    const active = idx === index;
    item.classList.toggle("is-active", active);
    const badge = item.querySelector(".playlist-item-badge");
    if (badge) {
      const src = item.dataset.source;
      badge.textContent = active
        ? audioEngine.isPlaying
          ? "♪"
          : "•"
        : src === "youtube"
          ? "YT"
          : src === "file"
            ? "MP3"
            : "";
    }
  });
}

function renderPlaylist() {
  const tracks = audioEngine.getTracks();
  playlistList.innerHTML = "";
  tracks.forEach((track, idx) => {
    const li = document.createElement("li");
    li.className = `playlist-item${idx === audioEngine.currentIndex ? " is-active" : ""}`;
    li.dataset.source = track.source;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "playlist-item-btn";
    btn.addEventListener("click", () => {
      const selected = audioEngine.selectTrack(idx, true);
      if (selected) showToast(`Đang phát: ${selected.title}`);
    });

    const copy = document.createElement("span");
    copy.className = "playlist-item-copy";

    const title = document.createElement("span");
    title.className = "playlist-item-title";
    title.textContent = `${idx + 1}. ${track.title}`;

    const sub = document.createElement("span");
    sub.className = "playlist-item-sub";
    sub.textContent = track.subtitle || "Hộp nhạc Giáng sinh";

    copy.appendChild(title);
    copy.appendChild(sub);

    const badge = document.createElement("span");
    badge.className = "playlist-item-badge";
    badge.textContent = getTrackBadge(track, idx === audioEngine.currentIndex, audioEngine.isPlaying);

    btn.appendChild(copy);
    btn.appendChild(badge);
    li.appendChild(btn);

    if (track.source === "youtube" || track.source === "file") {
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "playlist-item-remove";
      removeBtn.title = `Xóa "${track.title}"`;
      removeBtn.setAttribute("aria-label", `Xóa ${track.title}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        const removed = audioEngine.removeTrack(idx);
        if (!removed) return;
        if (removed.source === "youtube") {
          saveYouTubeTracks(audioEngine.getYouTubeTracks());
        }
        renderPlaylist();
        updateNowPlaying(audioEngine.getCurrentTrack(), audioEngine.currentIndex);
        showToast(`Đã xóa: ${removed.title}`);
      });
      li.appendChild(removeBtn);
    }

    playlistList.appendChild(li);
  });
}

function syncSfxUi(enabled) {
  if (!btnSfx) return;
  btnSfx.setAttribute("aria-checked", String(enabled));
  setIcon(sfxGlyph, enabled ? "bell" : "bell-off");
}

let hasMounted = false;
let handTracker = null;
let photoOpenedByGesture = false;
let cameraActive = false;
let availableCameras = [];
let selectedCameraId = userSettings.cameraId || "";
let cameraSwitching = false;
let savedStateBeforeVHeart = null;

const audioEngine = new AudioEngine({
  sfxEnabled: userSettings.sfxEnabled,
  onTrackChange: (track, index) => {
    updateNowPlaying(track, index);
    if (hasMounted && track && (track.source === "synth" || track.source === "youtube")) {
      persistSettings({ trackId: track.id });
    }
  },
  onPlayStateChange: (playing) => {
    syncMusicUi(playing);
    updateNowPlaying(audioEngine.getCurrentTrack(), audioEngine.currentIndex);
  },
  onTrackMetaUpdate: (track, index) => {
    if (track && track.source === "youtube") {
      saveYouTubeTracks(audioEngine.getYouTubeTracks());
    }
    renderPlaylist();
    updateNowPlaying(track, index);
  },
  onError: (message) => {
    showToast(message || "Không thể phát bài nhạc này.");
  },
});
audioEngine.setYouTubeTracks(loadYouTubeTracks());
audioEngine.setVolume(userSettings.musicVolume / 100);
musicVolumeInput.value = String(userSettings.musicVolume);
musicVolumeLabel.textContent = `${userSettings.musicVolume}%`;
const savedTrackIdx = audioEngine.getTracks().findIndex((t) => t.id === userSettings.trackId);
if (savedTrackIdx >= 0) {
  audioEngine.selectTrack(savedTrackIdx, false);
}
renderPlaylist();
updateNowPlaying(audioEngine.getCurrentTrack(), audioEngine.currentIndex);
syncMusicUi(false);
syncSfxUi(audioEngine.sfxEnabled);
setDrawerTab(userSettings.drawerTab, false);
refreshIcons();
initLiquidGlass();
initPageTransition();

function dismissMenuForGesture() {
  if (!controlDrawer.hidden) {
    toggleMenu(false);
  }
}

function toggleMusicState() {
  const playing = audioEngine.toggleMusic();
  const track = audioEngine.getCurrentTrack();
  showToast(playing && track ? `Đang phát: ${track.title}` : "Đã tắt nhạc");
}

function toggleCarouselState() {
  const visible = treeScene.toggleCarousel();
  btnCarousel.setAttribute("aria-checked", String(visible));
  persistSettings({ carouselVisible: visible });
  showToast(visible ? "Đã hiện vòng quay ngựa gỗ" : "Đã ẩn vòng quay ngựa gỗ");
}

let allMemories = DEFAULT_MEMORIES.map((m) => ({ ...m, isUser: false }));
let hideDefaults = false;
let hideDefaultsTouched = false;
const legacySharePayload = decodeSharePayload(parseShareTokenFromHash(window.location.hash));
const shareCodeFromHash = legacySharePayload ? null : parseShareCodeFromHash(window.location.hash);
let shareMode = legacySharePayload || (shareCodeFromHash ? [] : null);
let pendingInvitation = null;

function enterShareMode(photoCount = 1) {
  document.body.classList.add("is-share-mode");
  document.body.classList.toggle("is-share-multi", photoCount > 1);
  if (shareBannerEl) shareBannerEl.hidden = false;
  if (btnShareReopen) btnShareReopen.hidden = !pendingInvitation;
  if (shareBannerTextEl) {
    shareBannerTextEl.textContent =
      photoCount > 1 ? `Cây thông được chia sẻ · ${photoCount} ảnh` : "Cây thông được chia sẻ";
  }
  refreshIcons();
}

function clearShareMode(message) {
  shareMode = null;
  pendingInvitation = null;
  document.body.classList.remove("is-share-mode", "is-share-multi", "is-invitation-mode");
  if (shareBannerEl) shareBannerEl.hidden = true;
  if (btnShareReopen) btnShareReopen.hidden = true;
  if (window.location.hash) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }
  if (message) showToast(message);
}

async function persistAlbum() {
  if (shareMode) return;
  const ok = await saveAlbumState({ memories: allMemories, hideDefaults, hideDefaultsTouched });
  if (typeof albumModal !== "undefined") {
    albumModal.setSaveStatus(ok ? "✓ Đã tự động lưu" : "Không lưu được vào trình duyệt");
  }
}

function applyMemoriesToScene() {
  treeScene.setMemories(buildVisibleMemories(allMemories, hideDefaults));
}

function onThemeChangeRefreshAlbum() {
  if (typeof albumModal !== "undefined" && albumModal.isOpen()) {
    albumModal.refresh();
  }
}

const initialQuality = detectDefaultQuality({
  hasSavedPreference: hasSavedQualityPreference(),
  savedQuality: userSettings.qualityMode,
  ...readBrowserHardwareEnv(),
});
updateQualityButton(initialQuality);

const treeScene = new TreeScene(container, {
  initialTheme: userSettings.theme,
  initialNebulaLayout: userSettings.nebulaLayout,
  initialQuality,
  lockQuality: hasSavedQualityPreference(),
  onNebulaLayoutChange: (layoutId) => {
    nebulaButtons.forEach((btn) => {
      const active = btn.dataset.layout === layoutId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (hasMounted && layoutId !== "heart" && !savedStateBeforeVHeart) {
      persistSettings({ nebulaLayout: layoutId });
    }
  },
  onQualityChange: (qualityMode, auto) => {
    updateQualityButton(qualityMode);
    if (auto) {
      showToast("Đã tự chuyển sang chế độ Mượt để tối ưu FPS");
    } else if (hasMounted) {
      persistSettings({ qualityMode });
    }
  },
  onThemeChange: (theme) => {
    document.body.dataset.theme = theme.id;
    styleLabel.textContent = theme.fullName;
    styleButtons.forEach((btn) => {
      const active = btn.dataset.style === theme.id;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (hasMounted) {
      persistSettings({ theme: theme.id });
      audioEngine.playChime("theme");
      onThemeChangeRefreshAlbum();
    }
  },
  onModeChange: (mode) => {
    const isNebula = mode === "nebula";
    btnMode.setAttribute("aria-checked", String(isNebula));
    if (handTracker) {
      handTracker.syncMode(mode);
    }
    if (hasMounted) {
      if (!savedStateBeforeVHeart) {
        persistSettings({ mode });
      }
      audioEngine.playChime("morph");
    }
  },
  onFlipChange: (flipped) => {
    btnFlipPhoto.setAttribute("aria-pressed", String(flipped));
    const labelEl = btnFlipPhoto.querySelector(".btn-text");
    if (labelEl) {
      labelEl.textContent = flipped ? "Mặt trước" : "Lật thiệp";
    } else {
      btnFlipPhoto.textContent = flipped ? "Mặt trước" : "Lật thiệp";
    }
  },
  onPhotoChange: (info) => {
    document.body.classList.toggle("is-inspecting-photo", Boolean(info));
    if (!info) {
      photoOpenedByGesture = false;
      photoControls.hidden = true;
      treeScene.setFocusControlsVisible(false);
      if (hasMounted) audioEngine.playChime("close");
      return;
    }
    // Hide bottom photo bar when opened via hand pinch to keep gesture mode clean & avoid PIP overlap
    photoControls.hidden = photoOpenedByGesture;
    treeScene.setFocusControlsVisible(!photoOpenedByGesture);
    photoTitle.textContent = info.memory.title;
    const dateText = info.memory.date || "";
    photoDate.textContent = info.total > 1 ? `${dateText} (${info.index + 1}/${info.total})`.trim() : dateText;
    if (hasMounted) audioEngine.playChime("open");
  },
});
if (!userSettings.carouselVisible && treeScene.carousel) {
  treeScene.carousel.setVisible(false);
}
btnCarousel.setAttribute("aria-checked", String(userSettings.carouselVisible));
if (userSettings.mode === "nebula") {
  treeScene.setMode("nebula");
}
hasMounted = true;

let handTrackerPromise = null;
async function ensureHandTracker() {
  if (handTracker) return handTracker;
  if (handTrackerPromise) return handTrackerPromise;

  handTrackerPromise = import("./handTracker.js?v=cam1")
    .then(({ HandTracker }) => {
      handTracker = new HandTracker({
        videoEl,
        canvasEl: handOverlay,
        onRotate: (vx, targetTilt, isSteering) => {
          treeScene.applyHandSteering(vx, targetTilt, isSteering);
        },
        onZoom: (targetDistance) => treeScene.applyHandZoom(targetDistance),
        onPinchStart: () => {
          dismissMenuForGesture();
          if (treeScene.focusedIndex === null) {
            photoOpenedByGesture = true;
            treeScene.openFrontmostPhoto();
          }
        },
        onPinchEnd: () => {
          treeScene.closeFocusedPhoto();
        },
        onFlipChange: (flipped) => {
          if (treeScene.setFocusedPhotoFlipped(flipped)) {
            audioEngine.playChime("open");
          }
        },
        onVHeartStart: () => {
          if (!savedStateBeforeVHeart) {
            savedStateBeforeVHeart = {
              mode: treeScene.mode,
              layout: treeScene.nebulaLayoutId,
            };
          }
          treeScene.setNebulaLayout("heart");
          if (treeScene.mode !== "nebula") {
            treeScene.setMode("nebula");
          }
        },
        onVHeartEnd: () => {
          if (!savedStateBeforeVHeart) return;
          const saved = savedStateBeforeVHeart;
          savedStateBeforeVHeart = null;
          treeScene.setNebulaLayout(saved.layout);
          if (treeScene.mode !== saved.mode) {
            treeScene.setMode(saved.mode);
          }
        },
        onOpenPalm: () => {
          if (treeScene.mode !== "nebula") {
            treeScene.setMode("nebula");
            showToast("Đã tách cây thành bầu trời sao");
          }
        },
        onClosedFist: () => {
          const hadPhoto = treeScene.focusedIndex !== null;
          if (hadPhoto) {
            treeScene.closeFocusedPhoto();
          }
          if (treeScene.mode !== "tree") {
            treeScene.setMode("tree");
            showToast(hadPhoto ? "Đã thu cây thông và đóng ảnh" : "Đã thu gọn về cây thông");
          } else if (hadPhoto) {
            showToast("Đã đóng ảnh");
          }
        },
        onPeace: () => {
          const currentIndex = THEME_ORDER.indexOf(treeScene.themeId);
          const nextThemeId = THEME_ORDER[(currentIndex + 1) % THEME_ORDER.length];
          treeScene.applyTheme(nextThemeId);
          showToast(`Đã đổi màu cây: ${THEMES[nextThemeId].label}`);
        },
        onShaka: () => {
          const selectableLayouts = NEBULA_LAYOUTS.filter((item) => item.id !== "heart");
          const currentIndex = selectableLayouts.findIndex((item) => item.id === treeScene.nebulaLayoutId);
          const nextLayout = selectableLayouts[(currentIndex + 1) % selectableLayouts.length];
          treeScene.setNebulaLayout(nextLayout.id);
          if (treeScene.mode !== "nebula") {
            treeScene.setMode("nebula");
          }
          audioEngine.playChime("morph");
          showToast(`Đã đổi hình sao: ${nextLayout.icon} ${nextLayout.label}`);
        },
        onThumbsUp: () => {
          toggleMusicState();
        },
        onRock: () => {
          toggleCarouselState();
        },
        onStatus: (text, gestureKey = "idle", progress = 0) => {
          gesturePill.textContent = text;
          setActiveGesture(gestureKey, progress);
          document.body.classList.toggle("is-gesture-active", cameraActive && gestureKey !== "idle");
        },
      });
      handTracker.syncMode(treeScene.mode);
      return handTracker;
    })
    .catch((err) => {
      handTrackerPromise = null;
      throw err;
    });

  return handTrackerPromise;
}

// Style switcher
styleButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    treeScene.applyTheme(btn.dataset.style);
  });
});

// Nebula formation switcher
nebulaButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    treeScene.setNebulaLayout(btn.dataset.layout);
    audioEngine.playChime("morph");
    if (treeScene.mode !== "nebula") {
      showToast(`Đã chọn quỹ đạo: ${btn.textContent.trim()} (xòe tay để bung)`);
    }
  });
});

// Mode toggle
btnMode.addEventListener("click", () => {
  treeScene.toggleMode();
});

// Carousel ring toggle
btnCarousel.addEventListener("click", () => {
  toggleCarouselState();
});

// Music-box audio toggle (optional when duplicate button is absent)
if (btnMusic) {
  btnMusic.addEventListener("click", () => {
    toggleMusicState();
  });
}

// Playlist controls
btnPrevTrack.addEventListener("click", () => {
  const track = audioEngine.prevTrack(true);
  if (track) showToast(`Đang phát: ${track.title}`);
});

btnPlayTrack.addEventListener("click", () => {
  toggleMusicState();
});

btnNextTrack.addEventListener("click", () => {
  const track = audioEngine.nextTrack(true);
  if (track) showToast(`Đang phát: ${track.title}`);
});

btnAddMusic.addEventListener("click", () => musicFileInput.click());
musicVolumeInput.addEventListener("input", () => {
  const pct = Number(musicVolumeInput.value);
  audioEngine.setVolume(pct / 100);
  musicVolumeLabel.textContent = `${pct}%`;
  persistSettings({ musicVolume: pct });
});
musicFileInput.addEventListener("change", () => {
  const files = Array.from(musicFileInput.files || []);
  musicFileInput.value = "";
  const { addedCount, firstAddedIndex } = audioEngine.addLocalFiles(files);
  if (addedCount === 0) {
    if (files.length > 0) {
      showToast("Vui lòng chọn file âm thanh hợp lệ (MP3, WAV, M4A, OGG…).");
    }
    return;
  }
  renderPlaylist();
  const firstTrack = audioEngine.selectTrack(firstAddedIndex, true);
  showToast(
    addedCount === 1 && firstTrack
      ? `Đã thêm & phát: ${firstTrack.title}`
      : `Đã thêm ${addedCount} bài nhạc vào playlist`
  );
});

if (youtubeAddForm && youtubeUrlInput && btnAddYoutube) {
  youtubeAddForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = youtubeUrlInput.value.trim();
    const videoId = parseYouTubeVideoId(raw);
    if (!videoId) {
      showToast("Link YouTube chưa hợp lệ. Hãy dán link youtube.com hoặc youtu.be.");
      youtubeUrlInput.focus();
      return;
    }

    const labelSpan = btnAddYoutube.querySelector("span");
    btnAddYoutube.disabled = true;
    youtubeUrlInput.disabled = true;
    if (labelSpan) labelSpan.textContent = "Đang tải...";

    try {
      const meta = await fetchYouTubeMeta(videoId);
      const { added, index, track } = audioEngine.addYouTubeTrack({
        videoId,
        title: meta.title,
        subtitle: meta.subtitle,
      });
      saveYouTubeTracks(audioEngine.getYouTubeTracks());
      renderPlaylist();
      if (index >= 0) {
        audioEngine.selectTrack(index, true);
      }
      youtubeUrlInput.value = "";
      if (track) {
        showToast(added ? `Đã thêm & phát: ${track.title}` : `Đang phát lại: ${track.title}`);
      }
    } finally {
      btnAddYoutube.disabled = false;
      youtubeUrlInput.disabled = false;
      if (labelSpan) labelSpan.textContent = "Thêm";
    }
  });
}

// Quality mode selector (Cao <-> Mượt)
qualityButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.quality;
    if (treeScene.qualityMode === next) return;
    treeScene.setQualityMode(next, false);
    showToast(next === "eco" ? "Chế độ Mượt (tối ưu GPU)" : "Chế độ Đồ họa cao");
  });
});

// Gesture/action bell chime toggle (persisted in localStorage)
if (btnSfx) {
  btnSfx.addEventListener("click", () => {
    const enabled = audioEngine.toggleSfx();
    persistSettings({ sfxEnabled: enabled });
    syncSfxUi(enabled);
    showToast(enabled ? "Đã bật tiếng cử chỉ" : "Đã tắt tiếng cử chỉ");
  });
}

// Camera hand-tracking toggle (auto-collapses to icon-only circle 2s after toggling)
let cameraCompactTimer = null;

function scheduleCameraCompact(delayMs = 2000) {
  if (cameraCompactTimer !== null) {
    clearTimeout(cameraCompactTimer);
    cameraCompactTimer = null;
  }
  btnCamera.classList.remove("is-compact");
  cameraCompactTimer = setTimeout(() => {
    cameraCompactTimer = null;
    btnCamera.classList.add("is-compact");
  }, delayMs);
}

function setCameraLabel(active) {
  const label = active ? "Tắt camera" : "Bật camera";
  btnCamera.setAttribute("aria-pressed", String(active));
  btnCamera.setAttribute("aria-label", label);
  btnCamera.setAttribute(
    "title",
    active ? "Tắt camera điều khiển bằng tay" : "Bật camera điều khiển bằng tay"
  );
  setIcon(btnCamera.querySelector(".btn-icon"), active ? "camera-off" : "camera");
  btnCamera.querySelector(".btn-text").textContent = label;
}

function renderCameraPicker(activeId = "") {
  const show = shouldShowCameraPicker(availableCameras);
  if (cameraPickerRow) cameraPickerRow.hidden = !show;
  if (btnSwitchCamera) btnSwitchCamera.hidden = !show;
  if (!show) return;

  selectedCameraId = resolveCameraSelection(availableCameras, selectedCameraId, activeId);
  if (cameraSelect) {
    cameraSelect.textContent = "";
    availableCameras.forEach((cam) => {
      const opt = document.createElement("option");
      opt.value = cam.deviceId;
      opt.textContent = cam.label;
      cameraSelect.appendChild(opt);
    });
    cameraSelect.value = selectedCameraId;
  }

  const activeCam = availableCameras.find((cam) => cam.deviceId === selectedCameraId);
  if (btnSwitchCamera) {
    btnSwitchCamera.title = activeCam
      ? `Đang dùng: ${activeCam.label} · Bấm để chuyển camera`
      : "Chuyển sang camera khác";
  }
}

async function refreshCameraList(activeId = "") {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== "function") {
    availableCameras = [];
    renderCameraPicker("");
    return;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    availableCameras = normalizeVideoInputs(devices);
    renderCameraPicker(activeId);
  } catch {
    availableCameras = [];
    renderCameraPicker("");
  }
}

async function handleSelectCamera(nextDeviceId) {
  if (cameraSwitching || !nextDeviceId) return;
  if (cameraActive && handTracker && nextDeviceId === handTracker.getActiveDeviceId()) return;

  const targetCam = availableCameras.find((cam) => cam.deviceId === nextDeviceId);
  const label = targetCam ? targetCam.label : "camera đã chọn";

  if (!cameraActive || !handTracker) {
    selectedCameraId = nextDeviceId;
    persistSettings({ cameraId: nextDeviceId });
    renderCameraPicker();
    showToast(`Đã chọn ${label}`);
    return;
  }

  cameraSwitching = true;
  if (cameraSelect) cameraSelect.disabled = true;
  if (btnSwitchCamera) btnSwitchCamera.disabled = true;
  try {
    const actualId = await handTracker.switchCamera(nextDeviceId);
    selectedCameraId = actualId || nextDeviceId;
    persistSettings({ cameraId: selectedCameraId });
    await refreshCameraList(selectedCameraId);
    showToast(`Đã chuyển sang ${label}`);
  } catch {
    const fallbackId = handTracker.getActiveDeviceId() || selectedCameraId;
    if (cameraSelect) cameraSelect.value = fallbackId;
    showToast("Không thể chuyển sang camera này.");
  } finally {
    cameraSwitching = false;
    if (cameraSelect) cameraSelect.disabled = false;
    if (btnSwitchCamera) btnSwitchCamera.disabled = false;
  }
}

if (cameraSelect) {
  cameraSelect.addEventListener("change", () => {
    handleSelectCamera(cameraSelect.value);
  });
}

if (btnSwitchCamera) {
  btnSwitchCamera.addEventListener("click", () => {
    const nextId = getNextCameraId(availableCameras, selectedCameraId);
    if (nextId) handleSelectCamera(nextId);
  });
}

if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === "function") {
  navigator.mediaDevices.addEventListener("devicechange", () => {
    refreshCameraList(cameraActive && handTracker ? handTracker.getActiveDeviceId() : "");
  });
}

refreshCameraList().catch(() => {});

btnCamera.addEventListener("click", async () => {
  if (cameraActive) {
    if (handTracker) handTracker.stop();
    cameraActive = false;
    if (tabDotCamera) tabDotCamera.hidden = true;
    document.body.classList.remove("is-gesture-active");
    cameraPip.hidden = true;
    setCameraLabel(false);
    setActiveGesture("idle");
    scheduleCameraCompact(2000);
    showToast("Đã tắt camera");
    return;
  }

  btnCamera.disabled = true;
  if (cameraCompactTimer !== null) {
    clearTimeout(cameraCompactTimer);
    cameraCompactTimer = null;
  }
  btnCamera.classList.remove("is-compact");
  cameraPip.hidden = false;
  try {
    const tracker = await ensureHandTracker();
    await tracker.start(selectedCameraId);
    const activeId = tracker.getActiveDeviceId();
    if (activeId) {
      selectedCameraId = activeId;
      persistSettings({ cameraId: activeId });
    }
    await refreshCameraList(activeId);
    cameraActive = true;
    if (tabDotCamera) tabDotCamera.hidden = false;
    setCameraLabel(true);
    scheduleCameraCompact(2000);
    showToast("Đã bật điều khiển bằng tay");
  } catch (err) {
    if (handTracker) handTracker.stop();
    cameraPip.hidden = true;
    cameraActive = false;
    if (tabDotCamera) tabDotCamera.hidden = true;
    setCameraLabel(false);
    scheduleCameraCompact(2000);
    const message =
      err && err.name === "NotAllowedError"
        ? "Bạn chưa cấp quyền camera cho trình duyệt."
        : err && err.name === "NotFoundError"
          ? "Không tìm thấy webcam trên thiết bị."
          : err?.message || "Không thể khởi động nhận diện tay.";
    showToast(message);
  } finally {
    btnCamera.disabled = false;
  }
});

const shareDialog = new ShareDialog({
  modalEl: shareModalEl,
  onNotify: (message) => showToast(message),
});

if (btnShareExit) {
  btnShareExit.addEventListener("click", () => {
    window.location.href = `${window.location.origin}${window.location.pathname}`;
  });
}

const albumModal = new AlbumModal({
  modalEl: albumModalEl,
  getMemories: () => buildVisibleMemories(allMemories, hideDefaults),
  getHideDefaults: () => hideDefaults,
  hasUserPhotos: () => allMemories.some((m) => m.isUser),
  getFrameStyle: () => treeScene.theme.frameStyle,
  onAddFiles: async (files) => {
    try {
      const loaded = await Promise.all(files.map((file) => loadImageFile(file)));
      allMemories = [...loaded, ...allMemories];
      hideDefaults = true;
      hideDefaultsTouched = true;
      applyMemoriesToScene();
      await persistAlbum();
      showToast(`Đã thêm ${loaded.length} ảnh và tự động lưu`);
      return loaded[0]?.id || null;
    } catch (err) {
      showToast(err?.message || "Không thể tải ảnh lên.");
      return null;
    }
  },
  onReplaceImage: async (memoryId, file) => {
    try {
      const loaded = await loadImageFile(file);
      const target = allMemories.find((m) => m.id === memoryId);
      if (!target) return;
      target.img = loaded.img;
      target.imageDataUrl = loaded.imageDataUrl;
      target.isUser = true;
      hideDefaults = true;
      hideDefaultsTouched = true;
      applyMemoriesToScene();
      await persistAlbum();
      showToast("Đã đổi ảnh mới cho tấm thiệp");
    } catch (err) {
      showToast(err?.message || "Không thể đổi ảnh.");
    }
  },
  onUpdateMemory: async (memoryId, patch) => {
    const target = allMemories.find((m) => m.id === memoryId);
    if (!target) return;
    Object.assign(target, patch);
    treeScene.updateMemoryById(memoryId, patch);
    await persistAlbum();
  },
  onMoveMemory: async (memoryId, delta) => {
    const visible = buildVisibleMemories(allMemories, hideDefaults);
    const visIdx = visible.findIndex((m) => m.id === memoryId);
    const targetVisIdx = visIdx + delta;
    if (visIdx < 0 || targetVisIdx < 0 || targetVisIdx >= visible.length) return;
    const neighborId = visible[targetVisIdx].id;
    const idxA = allMemories.findIndex((m) => m.id === memoryId);
    const idxB = allMemories.findIndex((m) => m.id === neighborId);
    if (idxA < 0 || idxB < 0) return;
    const tmp = allMemories[idxA];
    allMemories[idxA] = allMemories[idxB];
    allMemories[idxB] = tmp;
    applyMemoriesToScene();
    await persistAlbum();
  },
  onDeleteMemory: async (memoryId) => {
    if (allMemories.length <= 1) return;
    const removedIdx = allMemories.findIndex((m) => m.id === memoryId);
    if (removedIdx < 0) return;
    const removedItem = allMemories[removedIdx];
    const prevHideDefaults = hideDefaults;
    allMemories = allMemories.filter((m) => m.id !== memoryId);
    if (!allMemories.some((m) => m.isUser)) {
      hideDefaults = false;
    }
    applyMemoriesToScene();
    showToast(`Đã xóa "${removedItem.title}"`, {
      label: "Hoàn tác",
      onClick: async () => {
        const insertAt = Math.max(0, Math.min(removedIdx, allMemories.length));
        allMemories.splice(insertAt, 0, removedItem);
        hideDefaults = prevHideDefaults;
        applyMemoriesToScene();
        await persistAlbum();
        if (albumModal.isOpen()) {
          albumModal.selectedId = removedItem.id;
          albumModal.refresh(true);
        }
      },
    });
    await persistAlbum();
  },
  onToggleHideDefaults: async (nextHide) => {
    hideDefaults = Boolean(nextHide) && allMemories.some((m) => m.isUser);
    hideDefaultsTouched = true;
    applyMemoriesToScene();
    await persistAlbum();
  },
  onResetDefaults: async () => {
    allMemories = DEFAULT_MEMORIES.map((m) => ({ ...m, isUser: false }));
    hideDefaults = false;
    hideDefaultsTouched = false;
    applyMemoriesToScene();
    await clearSavedAlbum();
    albumModal.setSaveStatus("✓ Đã khôi phục mẫu");
    showToast("Đã khôi phục 8 ảnh mẫu ban đầu");
  },
});

function getSharablePhotos() {
  return allMemories.filter((m) => m && m.isUser && typeof m.imageDataUrl === "string" && m.imageDataUrl);
}

const inviteExperience = new InviteExperience({
  stageEl: inviteStageEl,
  onEnterTree: () => {
    treeScene.playBuildIntro();
    if (btnShareReopen && !btnShareReopen.hidden) {
      btnShareReopen.focus({ preventScroll: true });
    }
  },
  onPreviewClose: () => {
    inviteComposer.focusPreview();
  },
});

const inviteComposer = new InviteComposer({
  modalEl: inviteModalEl,
  onNotify: (message) => showToast(message),
  onPreview: (invitation) => {
    if (!inviteComposer.isOpen() || inviteExperience.isOpen()) return;
    inviteExperience.open(invitation, { preview: true, fade: true });
  },
  onSubmit: async (invitation, { onProgress } = {}) => {
    const photos = getSharablePhotos();
    if (photos.length === 0) {
      throw new Error("Chưa có ảnh của bạn để chia sẻ — thêm ảnh vào album trước nhé.");
    }
    const uploaded = await uploadShareAlbum(
      photos.map((m) => ({
        imageDataUrl: m.imageDataUrl,
        title: m.title || "",
        date: m.date || "",
        wish: m.wish || "",
      })),
      { endpoint: SHARE_UPLOAD_ENDPOINT, onProgress }
    );
    const code = await createShareAlbum(uploaded, { endpoint: SHARE_UPLOAD_ENDPOINT, invitation });
    const link = buildShortShareLink(`${window.location.origin}${window.location.pathname}`, code);
    shareDialog.open(link);
  },
});

function openInviteComposer() {
  if (shareMode || inviteComposer.isOpen()) return;
  const photos = getSharablePhotos();
  if (photos.length === 0) {
    showToast("Chưa có ảnh của bạn để chia sẻ — thêm ảnh vào album trước nhé.");
    albumModal.open();
    return;
  }
  inviteComposer.open();
}

if (btnShareTree) {
  if (SHARE_UPLOAD_ENDPOINT) {
    btnShareTree.hidden = false;
    btnShareTree.addEventListener("click", openInviteComposer);
  } else {
    btnShareTree.hidden = true;
  }
}

if (btnShareReopen) {
  btnShareReopen.addEventListener("click", () => {
    if (pendingInvitation) inviteExperience.open(pendingInvitation, { fade: true });
  });
}

// Hydrate previously saved album from IndexedDB (static scene stays usable while it loads)
const albumHydrationPromise = (async () => {
  if (shareMode) {
    try {
      let items;
      let invitation = null;
      if (legacySharePayload) {
        items = legacySharePayload;
      } else {
        const record = await fetchShareRecord(shareCodeFromHash, { endpoint: SHARE_UPLOAD_ENDPOINT });
        items = record.items;
        invitation = record.invitation;
      }
      const sharedMemories = await Promise.all(
        items.map(async (item, index) => {
          const img = await loadSharedImage(item.imageUrl);
          return memoryFromSharePayload(item, img, index);
        })
      );
      allMemories = sharedMemories;
      hideDefaults = false;
      pendingInvitation = invitation;
      if (pendingInvitation) document.body.classList.add("is-invitation-mode");
      enterShareMode(sharedMemories.length);
      applyMemoriesToScene();
      return;
    } catch (err) {
      clearShareMode(err?.message || "Không mở được ảnh chia sẻ — đang hiện cây thông của bạn nhé.");
    }
  }
  const saved = await loadSavedAlbum();
  if (!saved || saved.memories.length === 0) return;
  const hydrated = await Promise.all(
    saved.memories.map(async (mem) => {
      if (mem.imageDataUrl) {
        try {
          const img = await dataUrlToImage(mem.imageDataUrl);
          return { ...mem, img, isUser: true };
        } catch {
          return mem;
        }
      }
      return mem;
    })
  );
  allMemories = hydrated;
  hideDefaultsTouched = Boolean(saved.hideDefaultsTouched);
  hideDefaults = Boolean(saved.hideDefaults) || (!hideDefaultsTouched && allMemories.some((m) => m.isUser));
  applyMemoriesToScene();
  if (albumModal.isOpen()) {
    albumModal.refresh();
  }
})();

// Open Album & Wish manager modal
btnAlbum.addEventListener("click", () => {
  if (shareMode) return;
  albumModal.open(treeScene.getFocusedMemoryId());
});

// Photo navigation
btnPrevPhoto.addEventListener("click", () => treeScene.cyclePhoto(-1));
btnNextPhoto.addEventListener("click", () => treeScene.cyclePhoto(1));
btnFlipPhoto.addEventListener("click", () => {
  treeScene.toggleFlipFocusedPhoto();
  audioEngine.playChime("open");
});
btnEditPhoto.addEventListener("click", () => {
  if (shareMode) return;
  const focusedId = treeScene.getFocusedMemoryId();
  albumModal.open(focusedId);
});
btnClosePhoto.addEventListener("click", () => treeScene.closeFocusedPhoto());

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (orientationGuard.isBlocked()) return;
  const tag = e.target && e.target.tagName;
  const isTyping = tag === "INPUT" || tag === "TEXTAREA";

  if (e.key === "Escape") {
    if (inviteExperience.isPreview()) {
      inviteExperience.dismiss();
    } else if (inviteExperience.isPendingPreview()) {
      inviteExperience.cancelPendingPreview();
    } else if (inviteComposer.isOpen()) {
      inviteComposer.close();
    } else if (shareDialog.isOpen()) {
      shareDialog.close();
    } else if (albumModal.isOpen()) {
      albumModal.close();
    } else if (treeScene.focusedIndex !== null) {
      treeScene.closeFocusedPhoto();
    } else if (!controlDrawer.hidden) {
      toggleMenu(false);
    }
    return;
  }

  if (isTyping || albumModal.isOpen() || shareDialog.isOpen() || inviteComposer.isOpen() || inviteExperience.isOpen()) return;

  if (e.key === "m" || e.key === "M") {
    toggleMenu();
  } else if (e.key === "ArrowRight" && treeScene.focusedIndex !== null) {
    treeScene.cyclePhoto(1);
  } else if (e.key === "ArrowLeft" && treeScene.focusedIndex !== null) {
    treeScene.cyclePhoto(-1);
  } else if ((e.key === "f" || e.key === "F") && treeScene.focusedIndex !== null) {
    treeScene.toggleFlipFocusedPhoto();
    audioEngine.playChime("open");
  } else if (e.key === " ") {
    e.preventDefault();
    treeScene.toggleMode();
  }
});

// Reveal the main screen once fonts, icons, album data, and the 3D scene are ready
(async () => {
  const withTimeout = (promise, ms) =>
    Promise.race([
      Promise.resolve(promise).catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, ms)),
    ]);
  const waitForFonts = () => {
    if (!document.fonts || !document.fonts.ready) return Promise.resolve();
    const sample = Promise.all([
      document.fonts.load('600 20px "Cormorant Garamond"'),
      document.fonts.load('500 16px "Be Vietnam Pro"'),
    ]).catch(() => {});
    return Promise.all([sample, document.fonts.ready]);
  };
  const waitForLucide = () =>
    new Promise((resolve) => {
      if (window.lucide) {
        resolve();
        return;
      }
      const started = performance.now();
      const poll = () => {
        if (window.lucide || performance.now() - started > 2600) {
          resolve();
          return;
        }
        setTimeout(poll, 60);
      };
      setTimeout(poll, 60);
    });

  const minVisibleMs = 750;
  const startedAt = performance.now();
  try {
    await withTimeout(
      Promise.all([waitForFonts(), waitForLucide(), withTimeout(albumHydrationPromise, 2600)]),
      3000
    );
    await withTimeout(treeScene.whenReady(9000), 9200);
    refreshIcons();
    const remain = minVisibleMs - (performance.now() - startedAt);
    if (remain > 0) await new Promise((resolve) => setTimeout(resolve, remain));
  } catch {
    // Never keep the loader on screen if an optional step failed
  }
  if (window.__christmasLoader) {
    window.__christmasLoader.hide();
  } else {
    const loader = document.getElementById("app-loader");
    if (loader) loader.classList.add("is-hidden");
  }
  if (pendingInvitation) {
    inviteExperience.open(pendingInvitation);
  } else {
    treeScene.playBuildIntro();
  }
})();
