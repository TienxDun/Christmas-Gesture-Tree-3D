import * as THREE from "three";
import { THEMES } from "./themes.js?v=perf1";
import {
  DEFAULT_MEMORIES,
  createMemoryCanvas,
  createCardBackCanvas,
  invalidateMemoryCache,
} from "./photoGenerator.js?v=album1";
import { CarouselRing } from "./carouselBuilder.js?v=carousel4";
import {
  fillParticleNebulaPositions,
  fillRibbonNebulaPositions,
  computeOrnamentNebulaPositions,
  computeGiftNebulaPositions,
  computePhotoNebulaTransforms,
} from "./nebulaLayouts.js?v=heart2";
import { Backdrop } from "./backdrop.js?v=perf1";
import { getQualityProfile } from "./perfConfig.js?v=perf2";

const TREE_PARTICLE_COUNT = 5800;
const TREE_PARTICLE_ECO = 2400;
const RIBBON_PARTICLE_COUNT = 640;
const RIBBON_PARTICLE_ECO = 280;
const SNOW_PARTICLE_COUNT = 480;
const SNOW_PARTICLE_ECO = 240;
const STARFIELD_COUNT = 650;
const STARFIELD_ECO = 280;
const TRAIL_COUNT = 72;
const ORNAMENT_COUNT = 72;
const GIFT_COUNT = 10;
const TREE_HEIGHT = 7.4;
const TREE_RADIUS = 3.05;
const STAGE_Y = -TREE_HEIGHT * 0.5 - 0.12;

const BUILD_FRONT_START = -0.2;
const BUILD_FRONT_END = 1.35;
const BUILD_SWEEP_DURATION = 2.25;
const BUILD_PHOTO_POP = 0.65;
const BUILD_GIFT_POP = 0.5;
const BUILD_STAR_START = 2.05;
const BUILD_STAR_POP = 0.75;
const BUILD_CAROUSEL_START = 1.85;
const BUILD_CAROUSEL_DURATION = 0.8;
const BUILD_DURATION = 3.05;

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const PARTICLE_VERTEX_SHADER = `
  attribute vec3 aTreePos;
  attribute vec3 aNebulaPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;

  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;
  uniform float uBuild;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vAppear;

  void main() {
    vColor = aColor;
    float easeMorph = uMorph * uMorph * (3.0 - 2.0 * uMorph);
    vec3 pos = mix(aTreePos, aNebulaPos, easeMorph);

    float hNorm = clamp(aTreePos.y / 7.4 + 0.49, -0.15, 1.15);
    float reveal = smoothstep(hNorm, hNorm + 0.12, uBuild);
    float spark = smoothstep(hNorm + 0.1, hNorm, uBuild) * (1.0 - smoothstep(hNorm + 0.3, hNorm + 0.1, uBuild));
    pos.y += (1.0 - reveal) * 0.45;
    vAppear = reveal;

    float sway = sin(uTime * 1.1 + aPhase * 6.2831) * (0.03 + 0.15 * easeMorph);
    pos.x += sway;
    pos.y += cos(uTime * 0.85 + aPhase * 6.2831) * (0.025 + 0.12 * easeMorph);

    vTwinkle = 0.62 + 0.38 * sin(uTime * 2.5 + aPhase * 12.566) + spark * 0.85;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (215.0 / max(1.0, -mvPosition.z));
    gl_PointSize = clamp(gl_PointSize * (0.4 + 0.6 * reveal) * (1.0 + spark * 0.5), 1.4, 30.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vAppear;
  uniform float uOpacity;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float core = smoothstep(0.5, 0.03, dist);
    float glow = pow(core, 1.85);
    vec3 finalColor = vColor * (0.9 + 0.72 * vTwinkle) * glow * 1.18;
    float alpha = core * uOpacity * (0.76 + 0.24 * vTwinkle) * vAppear;
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

const SNOW_VERTEX_SHADER = `
  attribute float aSpeed;
  attribute float aPhase;
  uniform float uTime;
  uniform float uSnowSpeed;
  uniform float uPixelRatio;

  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * aSpeed * uSnowSpeed + 11.0, 22.0) - 11.0;
    p.x += sin(uTime * 0.55 + aPhase * 6.2831) * 0.45;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp((24.0 + aSpeed * 12.0) * uPixelRatio / max(1.0, -mvPosition.z), 1.8, 12.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SNOW_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uOpacity;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float alpha = smoothstep(0.5, 0.08, dist) * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const RIBBON_TUBE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_TUBE_FRAGMENT = `
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  uniform float uBuild;

  void main() {
    float wave = 0.5 + 0.5 * sin((vUv.x * 18.0 - uTime * 2.6));
    float pulse = pow(wave, 2.2);
    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    float reveal = 1.0 - smoothstep(uBuild - 0.06, uBuild, vUv.x);
    vec3 col = mix(uColorB, uColorA, pulse) * (0.74 + pulse * 0.36);
    float alpha = (0.30 + 0.36 * pulse) * edgeFade * uOpacity * reveal;
    gl_FragColor = vec4(col, alpha);
  }
`;

const STAGE_FLOOR_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STAGE_FLOOR_FRAGMENT = `
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uFloorColor;
  uniform vec3 uRingColor;
  uniform float uOpacity;

  void main() {
    vec2 p = vUv - vec2(0.5);
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    float radialGlow = pow(1.0 - d, 2.4) * 0.26;
    float r1 = smoothstep(0.018, 0.0, abs(d - 0.64));
    float r2 = smoothstep(0.012, 0.0, abs(d - 0.78));
    float r3 = smoothstep(0.01, 0.0, abs(d - 0.42));

    float angle = atan(p.y, p.x);
    float shimmer1 = 0.6 + 0.4 * sin(angle * 8.0 + uTime * 0.9);
    float shimmer2 = 0.6 + 0.4 * cos(angle * 6.0 - uTime * 0.7);

    vec3 col = uFloorColor * radialGlow + uRingColor * (r1 * shimmer1 * 0.68 + r2 * shimmer2 * 0.45 + r3 * 0.25);
    float alpha = clamp((radialGlow * 0.5 + r1 * 0.62 + r2 * 0.42 + r3 * 0.22) * uOpacity, 0.0, 0.78);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SNOWGLOBE_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SNOWGLOBE_FRAGMENT = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  uniform float uOpacity;
  uniform vec3 uColor;
  void main() {
    float ndotv = clamp(abs(dot(vNormal, vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 5.2);
    float rimHighlight = pow(1.0 - ndotv, 10.0) * smoothstep(-0.2, 0.8, vNormal.y + vNormal.x * 0.4);
    vec3 col = min(uColor * (0.58 + rimHighlight * 0.45), vec3(0.62));
    float alpha = clamp((fresnel * 0.34 + rimHighlight * 0.14) * uOpacity, 0.0, 0.36);
    gl_FragColor = vec4(col, alpha);
  }
`;

function createSoftCircleTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.38, "rgba(255,255,255,0.68)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createStarFlareTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const cx = 128;
  const cy = 128;

  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 120);
  halo.addColorStop(0, "rgba(255,255,255,0.95)");
  halo.addColorStop(0.22, "rgba(255,244,210,0.45)");
  halo.addColorStop(0.55, "rgba(255,230,180,0.12)");
  halo.addColorStop(1, "rgba(255,230,180,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    const spike = ctx.createLinearGradient(0, 0, 0, 124);
    spike.addColorStop(0, "rgba(255,255,255,0.75)");
    spike.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = spike;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(0, 124);
    ctx.lineTo(4, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return new THREE.CanvasTexture(c);
}

export class TreeScene {
  constructor(container, options = {}) {
    this.container = container;
    this.onPhotoChange = options.onPhotoChange || (() => {});
    this.onModeChange = options.onModeChange || (() => {});
    this.onThemeChange = options.onThemeChange || (() => {});
    this.onQualityChange = options.onQualityChange || (() => {});
    this.onNebulaLayoutChange = options.onNebulaLayoutChange || (() => {});

    this.themeId = options.initialTheme || "luxury-gold";
    this.nebulaLayoutId = options.initialNebulaLayout || "galaxy";
    this.theme = THEMES[this.themeId];
    this.memories = DEFAULT_MEMORIES.map((m) => ({ ...m }));

    this.qualityMode = options.initialQuality === "eco" ? "eco" : "high"; // "high" | "eco"
    this.qualityProfile = getQualityProfile(this.qualityMode);
    this.userLockedQuality = Boolean(options.lockQuality);
    this.useBloom = this.qualityProfile.bloom;
    this.composer = null;
    this.bloomPass = null;
    this._composerPromise = null;
    this.envRT = null;
    this._envPromise = null;
    this._frameCounter = 0;
    this._giftsDirty = true;
    this._lastGiftMorph = -1;
    this._lastRenderTime = 0;
    this.perfFrames = 0;
    this.perfTimeAcc = 0;
    this.lowFpsStreak = 0;

    this.mode = "tree"; // "tree" | "nebula"
    this.morphCurrent = 0;
    this.morphTarget = 0;

    this.rotationY = 0;
    this.rotationVelocity = 0.0024;
    this.autoRotateSpeed = 0.002;
    this.tiltX = 0.08;
    this.targetTiltX = 0.08;

    this.cameraDistance = 17.5;
    this.targetCameraDistance = 13.8;
    this.rightPanelInset = 0;
    this.viewOffsetX = 0;
    this.targetViewOffsetX = 0;
    this._lastAppliedViewOffsetX = 0;

    this.focusedIndex = null;
    this.focusControlsVisible = false;
    this._focusFraming = { scale: 1.48, yShift: -0.04 };
    this.isCardFlipped = false;
    this.cardFlipAngle = 0;
    this.hoveredIndex = null;
    this.frontmostIndex = 0;
    this.handPresent = false;
    this.handPresentUntil = 0;
    this.onFlipChange = options.onFlipChange || (() => {});

    this.isDragging = false;
    this.dragMoved = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.pointerDirty = false;
    this.lastRaycastTime = 0;

    this.pointerNDC = new THREE.Vector2(-10, -10);
    this.raycaster = new THREE.Raycaster();
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.isPaused = false;
    this._rafId = null;
    this.buildActive = false;
    this.buildTime = 0;
    this.buildDuration = BUILD_DURATION;
    this.buildFront = BUILD_FRONT_END;

    this.photoItems = [];
    this.ornamentData = [];
    this.giftData = [];
    this.particleIsCore = new Uint8Array(TREE_PARTICLE_COUNT);

    this.trailIndex = 0;
    this.trailLife = new Float32Array(TRAIL_COUNT);
    this.lastTrailSpawn = 0;

    // Pre-allocated scratch objects (zero per-frame GC allocations)
    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._tmpWorld = new THREE.Vector3();
    this._tmpFocalLocal = new THREE.Vector3();
    this._tmpScaleVec = new THREE.Vector3();
    this._tmpTrailDir = new THREE.Vector3();
    this._tmpColor = new THREE.Color();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpParentQuat = new THREE.Quaternion();
    this._tmpInvQuat = new THREE.Quaternion();
    this._tmpEuler = new THREE.Euler();
    this._tmpParallaxQuat = new THREE.Quaternion();
    this._tmpTargetQuat = new THREE.Quaternion();
    this._dummy = new THREE.Object3D();
    this._bowDummy = new THREE.Object3D();
    this._giftParentMat = new THREE.Matrix4();
    this._bowLocalMat = new THREE.Matrix4();

    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.softCircleTex = createSoftCircleTexture();

    this._initRenderer();
    this._refreshFocusFraming();
    this._initLights();
    if (this.qualityProfile.pmrem) {
      this._ensureEnvironment();
    }
    this._initStarfield();
    this.backdrop = new Backdrop(this.scene, this.theme, STAGE_Y - 0.6);
    this._initStageBase();
    this._initSnowGlobe();
    this._initParticles();
    this._initRibbon();
    this._initSnow();
    this._initTrail();
    this._initOrnaments();
    this._initGifts();
    this._initStarTopper();
    this.carousel = new CarouselRing(this.theme.carousel, this.themeId);
    this.worldGroup.add(this.carousel.group);
    this._applyQualityResources();
    this._rebuildPhotoMeshes();
    this.applyTheme(this.themeId, true);
    this.setNebulaLayout(this.nebulaLayoutId, true);
    this._bindEvents();
    this._rafId = requestAnimationFrame(() => this._animate());
  }

  _refreshFocusFraming() {
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const focusDistance = 4.45;
    const viewH = 2 * focusDistance * Math.tan(fovRad);
    const viewW = viewH * this.camera.aspect;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    const compact = Math.min(vw, vh) <= 520;
    if (!coarse && !compact) {
      this._focusFraming.scale = this.camera.aspect < 0.75 ? 1.24 : 1.48;
      this._focusFraming.yShift = -0.04;
      return;
    }
    const cardW = 1.24;
    const visualH = 0.802 + 0.74;
    const visualCenterOffset = (0.802 - 0.74) / 2;
    const rootStyles = getComputedStyle(document.documentElement);
    const safeTop = parseFloat(rootStyles.getPropertyValue("--safe-top")) || 0;
    const safeBottom = parseFloat(rootStyles.getPropertyValue("--safe-bottom")) || 0;
    const edgePad = Math.max(8, vh * 0.015);
    const topPad = edgePad + safeTop;
    const bottomPad = this.focusControlsVisible
      ? Math.max(70, vh * 0.115) + safeBottom
      : Math.max(edgePad, safeBottom);
    const sidePad = Math.max(16, vw * 0.05);
    const availH = Math.max(80, vh - topPad - bottomPad);
    const availW = Math.max(80, vw - sidePad * 2);
    const scaleH = ((availH / vh) * viewH) / visualH;
    const scaleW = ((availW / vw) * viewW) / cardW;
    this._focusFraming.scale = Math.min(scaleH, scaleW);
    const shiftPx = (bottomPad - topPad) / 2;
    this._focusFraming.yShift =
      (shiftPx / vh) * viewH - visualCenterOffset * this._focusFraming.scale - 0.02;
  }

  setFocusControlsVisible(visible) {
    this.focusControlsVisible = Boolean(visible);
    this._refreshFocusFraming();
  }

  playBuildIntro(duration = BUILD_DURATION) {
    if (this.reducedMotion) return;
    this.buildActive = true;
    this.buildTime = 0;
    this.buildDuration = Math.max(1.2, Number(duration) || BUILD_DURATION);
    this.buildFront = BUILD_FRONT_START;
    this.treeMaterial.uniforms.uBuild.value = BUILD_FRONT_START;
    this.ribbonMaterial.uniforms.uBuild.value = BUILD_FRONT_START;
    this.ribbonTubeMaterial.uniforms.uBuild.value = 0;
    this._giftsDirty = true;
    this.hoveredIndex = null;
    if (this.focusedIndex !== null) this.closeFocusedPhoto();
    const span = BUILD_FRONT_END - BUILD_FRONT_START;
    for (const item of this.photoItems) {
      const hNorm = item.treePos.y / TREE_HEIGHT + 0.49;
      item.buildDelay = clamp01((hNorm - BUILD_FRONT_START) / span) * BUILD_SWEEP_DURATION + 0.06;
      if (!item.buildFromPos) item.buildFromPos = new THREE.Vector3();
      const len = Math.hypot(item.treePos.x, item.treePos.z) || 1;
      item.buildFromPos.set(
        item.treePos.x + (item.treePos.x / len) * 0.85,
        item.treePos.y + 0.3,
        item.treePos.z + (item.treePos.z / len) * 0.85
      );
    }
    if (this.carousel) this.carousel.setBuildReveal(0);
  }

  _getTargetPixelRatio() {
    const raw = window.devicePixelRatio || 1;
    return Math.min(raw, this.qualityProfile.dprCap);
  }

  _getDefaultCameraFraming(width, height) {
    const aspect = width / Math.max(1, height);
    if (aspect > 1.4) {
      // Wide 16:9 laptops (e.g. 1280x720): pull back so crown carousel clears top HUD & gifts clear bottom dock
      return { distance: 15.6, camY: 0.68 };
    }
    return { distance: 14.0, camY: 0.85 };
  }

  _initRenderer() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const pr = this._getTargetPixelRatio();
    const framing = this._getDefaultCameraFraming(width, height);
    this.targetCameraDistance = framing.distance;
    this.cameraDistance = framing.distance + 3.2;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.background);
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, this.theme.fogDensity);

    // Dedicated depth-cleared overlay scene so opened photos are NEVER occluded by any 3D object
    this.focusScene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    this.camera.position.set(0, framing.camY, this.cameraDistance);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: this.qualityMode === "eco" ? "default" : "high-performance",
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(pr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);

    if (this.useBloom) {
      this._ensureComposer();
    }

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
  }

  _ensureComposer() {
    if (this.composer || this._composerPromise) return;
    this._composerPromise = Promise.all([
      import("three/addons/postprocessing/EffectComposer.js"),
      import("three/addons/postprocessing/RenderPass.js"),
      import("three/addons/postprocessing/UnrealBloomPass.js"),
      import("three/addons/postprocessing/OutputPass.js"),
    ])
      .then(([{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }]) => {
        if (this.isPaused && !this.renderer) return;
        const width = this.container.clientWidth || window.innerWidth;
        const height = this.container.clientHeight || window.innerHeight;
        // Half-resolution bloom cuts GPU fill-rate by ~75% with smoother halo glow
        const composer = new EffectComposer(this.renderer);
        composer.addPass(new RenderPass(this.scene, this.camera));

        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
          this.theme.bloom.strength,
          this.theme.bloom.radius,
          this.theme.bloom.threshold
        );
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());

        this.composer = composer;
        this.bloomPass = bloomPass;
      })
      .catch(() => {
        this._composerPromise = null;
      });
  }

  _ensureEnvironment() {
    if (this.envRT || this._envPromise) return;
    this._envPromise = import("three/addons/environments/RoomEnvironment.js")
      .then(({ RoomEnvironment }) => {
        if (!this.renderer) return;
        try {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          const envScene = new RoomEnvironment();
          this.envRT = pmrem.fromScene(envScene, 0.04);
          this.scene.environment = this.envRT.texture;
          this.focusScene.environment = this.envRT.texture;
          envScene.dispose();
          pmrem.dispose();
        } catch {
          // Fallback safely if RoomEnvironment fails
        }
      })
      .catch(() => {
        this._envPromise = null;
      });
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, this.theme.ambientIntensity);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(this.theme.keyLightColor, 1.35);
    this.keyLight.position.set(6, 9, 8);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(this.theme.rimLightColor, 1.75, 30);
    this.rimLight.position.set(-6, 3, -7);
    this.scene.add(this.rimLight);

    this.topLight = new THREE.PointLight(0xffffff, 1.15, 18);
    this.topLight.position.set(0, TREE_HEIGHT * 0.56, 1.4);
    this.worldGroup.add(this.topLight);

    this.baseLight = new THREE.PointLight(0xffffff, 0.72, 12);
    this.baseLight.position.set(0, STAGE_Y + 0.8, 0.6);
    this.worldGroup.add(this.baseLight);

    // Dedicated balanced lighting for the depth-cleared focused photo frame
    this.focusScene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const focusKey = new THREE.DirectionalLight(0xfff2dc, 1.25);
    focusKey.position.set(4, 6, 8);
    this.focusScene.add(focusKey);
  }

  _initStarfield() {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(STARFIELD_COUNT * 3);
    for (let i = 0; i < STARFIELD_COUNT; i += 1) {
      const r = 24 + Math.random() * 26;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: this.softCircleTex,
      size: 0.24,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starfield = new THREE.Points(geom, mat);
    this.scene.add(this.starfield);
  }

  _initStageBase() {
    const discGeo = new THREE.PlaneGeometry(11.5, 11.5);
    this.stageMaterial = new THREE.ShaderMaterial({
      vertexShader: STAGE_FLOOR_VERTEX,
      fragmentShader: STAGE_FLOOR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFloorColor: { value: new THREE.Color(this.theme.floorGlowColor) },
        uRingColor: { value: new THREE.Color(this.theme.ringColor) },
        uOpacity: { value: 0.9 },
      },
    });
    this.stageMesh = new THREE.Mesh(discGeo, this.stageMaterial);
    this.stageMesh.rotation.x = -Math.PI / 2;
    this.stageMesh.position.y = STAGE_Y;
    this.worldGroup.add(this.stageMesh);
  }

  _initSnowGlobe() {
    const globeGeo = new THREE.SphereGeometry(5.9, 32, 24);
    this.snowGlobeMaterial = new THREE.ShaderMaterial({
      vertexShader: SNOWGLOBE_VERTEX,
      fragmentShader: SNOWGLOBE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uColor: { value: new THREE.Color("#9cf5ec") },
        uOpacity: { value: 0 },
      },
    });
    this.snowGlobeMesh = new THREE.Mesh(globeGeo, this.snowGlobeMaterial);
    this.snowGlobeMesh.position.y = 0.85;
    this.worldGroup.add(this.snowGlobeMesh);
  }

  _initParticles() {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const treePos = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const nebulaPos = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const colors = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const sizes = new Float32Array(TREE_PARTICLE_COUNT);
    const phases = new Float32Array(TREE_PARTICLE_COUNT);

    const tiers = 9;
    for (let i = 0; i < TREE_PARTICLE_COUNT; i += 1) {
      const isCore = i < TREE_PARTICLE_COUNT * 0.34;
      this.particleIsCore[i] = isCore ? 1 : 0;

      const hNorm = Math.pow(Math.random(), 0.8);
      const tierProgress = (hNorm * tiers) % 1;
      const tierFlare = 1.0 - tierProgress * 0.32;
      const taper = 1.0 - hNorm * 0.94;
      const maxR = taper * TREE_RADIUS * (isCore ? 0.62 : 1.06 * tierFlare);

      const angle = Math.random() * Math.PI * 2;
      const branchLobes = isCore ? 1.0 : 0.88 + 0.16 * Math.sin(angle * 7.0 + hNorm * 14.0);
      const radialBias = isCore ? Math.pow(Math.random(), 0.65) : 0.52 + 0.48 * Math.pow(Math.random(), 0.45);
      const r = maxR * branchLobes * radialBias;
      const droop = isCore ? 0 : (r / Math.max(0.2, maxR)) * 0.18;
      const y = (hNorm - 0.49) * TREE_HEIGHT - droop;

      const tx = Math.cos(angle) * r;
      const ty = y;
      const tz = Math.sin(angle) * r;

      treePos[i * 3] = tx;
      treePos[i * 3 + 1] = ty;
      treePos[i * 3 + 2] = tz;
      positions[i * 3] = tx;
      positions[i * 3 + 1] = ty;
      positions[i * 3 + 2] = tz;

      const arm = i % 3;
      const nr = 3.2 + Math.pow(Math.random(), 0.72) * 7.2;
      const na = (arm / 3) * Math.PI * 2 + nr * 0.48 + (Math.random() - 0.5) * 0.65;
      const ny = (Math.random() - 0.5) * (4.6 - Math.min(2.8, nr * 0.25));
      nebulaPos[i * 3] = Math.cos(na) * nr;
      nebulaPos[i * 3 + 1] = ny;
      nebulaPos[i * 3 + 2] = Math.sin(na) * nr;

      sizes[i] = isCore ? 0.12 + Math.random() * 0.15 : 0.11 + Math.random() * 0.23;
      phases[i] = Math.random();
    }

    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aTreePos", new THREE.BufferAttribute(treePos, 3));
    geom.setAttribute("aNebulaPos", new THREE.BufferAttribute(nebulaPos, 3));
    geom.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    this.treeMaterial = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: this._getTargetPixelRatio() },
        uOpacity: { value: 0.92 },
        uBuild: { value: BUILD_FRONT_END },
      },
    });

    this.treePoints = new THREE.Points(geom, this.treeMaterial);
    this.worldGroup.add(this.treePoints);
  }

  _initRibbon() {
    const curvePoints = [];
    const turns = 5.2;
    const steps = 120;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const y = (t - 0.48) * TREE_HEIGHT * 0.94;
      const r = (1.0 - t * 0.93) * (TREE_RADIUS + 0.26);
      const angle = t * Math.PI * 2 * turns;
      curvePoints.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    const curve = new THREE.CatmullRomCurve3(curvePoints);
    const tubeGeo = new THREE.TubeGeometry(curve, 140, 0.036, 6, false);

    this.ribbonTubeMaterial = new THREE.ShaderMaterial({
      vertexShader: RIBBON_TUBE_VERTEX,
      fragmentShader: RIBBON_TUBE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(this.theme.ribbonColorA) },
        uColorB: { value: new THREE.Color(this.theme.ribbonColorB) },
        uOpacity: { value: 0.9 },
        uBuild: { value: BUILD_FRONT_END },
      },
    });
    this.ribbonTubeMesh = new THREE.Mesh(tubeGeo, this.ribbonTubeMaterial);
    this.worldGroup.add(this.ribbonTubeMesh);

    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const treePos = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const nebulaPos = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const colors = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const sizes = new Float32Array(RIBBON_PARTICLE_COUNT);
    const phases = new Float32Array(RIBBON_PARTICLE_COUNT);

    for (let i = 0; i < RIBBON_PARTICLE_COUNT; i += 1) {
      const t = i / (RIBBON_PARTICLE_COUNT - 1);
      const y = (t - 0.48) * TREE_HEIGHT * 0.94;
      const baseR = (1.0 - t * 0.93) * (TREE_RADIUS + 0.28);
      const angle = t * Math.PI * 2 * turns;
      const tx = Math.cos(angle) * (baseR + (Math.random() - 0.5) * 0.16);
      const ty = y + (Math.random() - 0.5) * 0.14;
      const tz = Math.sin(angle) * (baseR + (Math.random() - 0.5) * 0.16);

      treePos[i * 3] = tx;
      treePos[i * 3 + 1] = ty;
      treePos[i * 3 + 2] = tz;
      positions[i * 3] = tx;
      positions[i * 3 + 1] = ty;
      positions[i * 3 + 2] = tz;

      const na = t * Math.PI * 4.0;
      const nr = 5.8 + Math.sin(t * Math.PI * 6) * 0.9;
      nebulaPos[i * 3] = Math.cos(na) * nr;
      nebulaPos[i * 3 + 1] = (t - 0.5) * 3.8;
      nebulaPos[i * 3 + 2] = Math.sin(na) * nr;

      sizes[i] = 0.13 + Math.random() * 0.15;
      phases[i] = Math.random();
    }

    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aTreePos", new THREE.BufferAttribute(treePos, 3));
    geom.setAttribute("aNebulaPos", new THREE.BufferAttribute(nebulaPos, 3));
    geom.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    this.ribbonMaterial = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: this._getTargetPixelRatio() },
        uOpacity: { value: 0.95 },
        uBuild: { value: BUILD_FRONT_END },
      },
    });

    this.ribbonPoints = new THREE.Points(geom, this.ribbonMaterial);
    this.worldGroup.add(this.ribbonPoints);
  }

  _initSnow() {
    // 100% GPU shader-driven snow (zero per-frame CPU loop or buffer upload)
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(SNOW_PARTICLE_COUNT * 3);
    const speeds = new Float32Array(SNOW_PARTICLE_COUNT);
    const phases = new Float32Array(SNOW_PARTICLE_COUNT);
    for (let i = 0; i < SNOW_PARTICLE_COUNT; i += 1) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
      speeds[i] = 0.45 + Math.random() * 1.1;
      phases[i] = Math.random();
    }
    geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geom.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    this.snowMaterial = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSnowSpeed: { value: this.theme.snowSpeed },
        uPixelRatio: { value: this._getTargetPixelRatio() },
        uColor: { value: new THREE.Color(this.theme.snowColor) },
        uOpacity: { value: 0.78 },
      },
    });
    this.snowPoints = new THREE.Points(geom, this.snowMaterial);
    this.scene.add(this.snowPoints);
  }

  _initTrail() {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(TRAIL_COUNT * 3);
    for (let i = 0; i < TRAIL_COUNT; i += 1) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = -999;
      pos[i * 3 + 2] = 0;
    }
    geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.trailMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(this.theme.trailColor),
      map: this.softCircleTex,
      size: 0.28,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailPoints = new THREE.Points(geom, this.trailMaterial);
    this.scene.add(this.trailPoints);
  }

  _spawnTrailAtNDC(ndcX, ndcY) {
    if (this.qualityMode === "eco" || this.reducedMotion) return;
    const now = performance.now();
    if (now - this.lastTrailSpawn < 28) return;
    this.lastTrailSpawn = now;

    this._tmpTrailDir.set(ndcX, ndcY, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    this._tmpVec2.copy(this.camera.position).addScaledVector(this._tmpTrailDir, 7.5);

    const posAttr = this.trailPoints.geometry.attributes.position;
    posAttr.setXYZ(
      this.trailIndex,
      this._tmpVec2.x + (Math.random() - 0.5) * 0.12,
      this._tmpVec2.y + (Math.random() - 0.5) * 0.12,
      this._tmpVec2.z + (Math.random() - 0.5) * 0.12
    );
    posAttr.needsUpdate = true;
    this.trailLife[this.trailIndex] = 1.0;
    this.trailIndex = (this.trailIndex + 1) % TRAIL_COUNT;
  }

  _initOrnaments() {
    // 72 ornaments rendered in ONE draw call via InstancedMesh
    this.sphereGeo = new THREE.SphereGeometry(0.14, 16, 16);
    this.crystalGeo = new THREE.OctahedronGeometry(0.17, 0);

    // Keep base color 0xffffff so per-instance colors multiply cleanly
    this.ornamentMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      iridescence: 0.2,
    });

    this.ornamentInst = new THREE.InstancedMesh(this.sphereGeo, this.ornamentMaterial, ORNAMENT_COUNT);
    this.ornamentInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.worldGroup.add(this.ornamentInst);

    for (let i = 0; i < ORNAMENT_COUNT; i += 1) {
      const hNorm = 0.08 + (i / ORNAMENT_COUNT) * 0.82;
      const y = (hNorm - 0.49) * TREE_HEIGHT;
      const r = (1.0 - hNorm * 0.93) * (TREE_RADIUS - 0.04);
      const angle = i * 2.39996 + (Math.random() - 0.5) * 0.2;

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const nr = 4.6 + Math.random() * 4.2;
      const na = Math.random() * Math.PI * 2;
      const ny = (Math.random() - 0.5) * 6.4;
      const nebulaPos = new THREE.Vector3(Math.cos(na) * nr, ny, Math.sin(na) * nr);

      this.ornamentData.push({
        treePos,
        nebulaPos,
        baseScale: 0.68 + Math.random() * 0.58,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _initGifts() {
    // 10 gifts × 5 sub-meshes reduced from 50 draw calls → 4 InstancedMesh draw calls
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const bandXGeo = new THREE.BoxGeometry(1.03, 1.03, 0.16);
    const bandZGeo = new THREE.BoxGeometry(0.16, 1.03, 1.03);
    const bowGeo = new THREE.TorusGeometry(0.14, 0.045, 7, 14);

    this.giftBoxMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.05,
      clearcoat: 0.06,
    });
    this.giftRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.88,
    });

    this.giftBoxInst = new THREE.InstancedMesh(boxGeo, this.giftBoxMat, GIFT_COUNT);
    this.giftBandXInst = new THREE.InstancedMesh(bandXGeo, this.giftRibbonMat, GIFT_COUNT);
    this.giftBandZInst = new THREE.InstancedMesh(bandZGeo, this.giftRibbonMat, GIFT_COUNT);
    this.giftBowInst = new THREE.InstancedMesh(bowGeo, this.giftRibbonMat, GIFT_COUNT * 2);

    this.giftBoxInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.giftBandXInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.giftBandZInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.giftBowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.worldGroup.add(this.giftBoxInst, this.giftBandXInst, this.giftBandZInst, this.giftBowInst);

    for (let i = 0; i < GIFT_COUNT; i += 1) {
      const w = 0.42 + (i % 3) * 0.15;
      const h = 0.34 + ((i + 1) % 3) * 0.14;
      const d = 0.42 + ((i + 2) % 3) * 0.12;
      const angle = (i / GIFT_COUNT) * Math.PI * 2 + (i % 2) * 0.18;
      const radius = 1.65 + (i % 3) * 0.68;

      const treePos = new THREE.Vector3(Math.cos(angle) * radius, STAGE_Y + h * 0.5, Math.sin(angle) * radius);
      const nebR = 5.4 + (i % 3) * 1.1;
      const nebulaPos = new THREE.Vector3(Math.cos(angle) * nebR, -2.8 + (i % 4) * 0.9, Math.sin(angle) * nebR);

      this.giftData.push({
        scale: new THREE.Vector3(w, h, d),
        treePos,
        nebulaPos,
        baseRotY: angle + Math.random() * 0.5,
        phase: i * 0.9,
      });
    }
  }

  _createStarShape(outerR, innerR) {
    const shape = new THREE.Shape();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }

  _initStarTopper() {
    this.starGroup = new THREE.Group();

    const outerGeo = new THREE.ExtrudeGeometry(this._createStarShape(0.48, 0.2), {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    outerGeo.center();

    this.starMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.starColor),
      emissive: new THREE.Color(this.theme.starEmissive),
      emissiveIntensity: 0.52,
      metalness: 0.65,
      roughness: 0.18,
    });
    const outerStar = new THREE.Mesh(outerGeo, this.starMaterial);

    const innerGeo = new THREE.ExtrudeGeometry(this._createStarShape(0.28, 0.11), {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    innerGeo.center();
    this.innerStarMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.theme.starColor),
      toneMapped: true,
    });
    const innerStar = new THREE.Mesh(innerGeo, this.innerStarMat);

    this.flareTex = createStarFlareTexture();
    this.flareMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      color: new THREE.Color(this.theme.flareColor),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starFlare = new THREE.Sprite(this.flareMat);
    this.starFlare.scale.set(1.65, 1.65, 1);

    this.starGroup.add(outerStar, innerStar, this.starFlare);
    this.starTreePos = new THREE.Vector3(0, TREE_HEIGHT * 0.51 + 0.36, 0);
    this.starNebulaPos = new THREE.Vector3(0, 4.15, 0);
    this.starGroup.position.copy(this.starTreePos);
    this.worldGroup.add(this.starGroup);
  }

  _disposePhotoItems() {
    this.photoItems.forEach((item) => {
      if (item.group.parent) {
        item.group.parent.remove(item.group);
      }
      if (item.frontTex) item.frontTex.dispose();
      if (item.backTex) item.backTex.dispose();
      item.frontMat.dispose();
      item.backMat.dispose();
      if (item.edgeMat && item.edgeMat !== this.photoEdgeMat) {
        item.edgeMat.dispose();
      }
      item.highlightMat.dispose();
    });
    this.photoItems = [];
  }

  _rebuildPhotoMeshes() {
    this._disposePhotoItems();

    if (!this.photoCardGeo) {
      this.photoCardGeo = new THREE.PlaneGeometry(1.12, 1.36);
      this.photoBodyGeo = new THREE.BoxGeometry(1.14, 1.38, 0.036);
      this.photoHighlightGeo = new THREE.PlaneGeometry(1.24, 1.48);
      this.photoRingGeo = new THREE.TorusGeometry(0.068, 0.014, 7, 16);
    }

    const total = this.memories.length;
    const goldenAngle = 2.3999632;

    const photoNebula = computePhotoNebulaTransforms(this.nebulaLayoutId, total);
    this.memories.forEach((memory, index) => {
      const group = new THREE.Group();

      const frontTex = new THREE.CanvasTexture(createMemoryCanvas(memory, this.theme.frameStyle));
      frontTex.colorSpace = THREE.SRGBColorSpace;
      frontTex.anisotropy = 2;

      const backTex = new THREE.CanvasTexture(createCardBackCanvas(memory, this.theme.frameStyle));
      backTex.colorSpace = THREE.SRGBColorSpace;
      backTex.anisotropy = 2;

      if (!this.photoEdgeMat) {
        this.photoEdgeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(this.theme.frameEdgeColor),
          metalness: 0.85,
          roughness: 0.24,
        });
      }
      this.photoEdgeMat.color.set(this.theme.frameEdgeColor);
      const edgeMat = this.photoEdgeMat;
      const bodyMesh = new THREE.Mesh(this.photoBodyGeo, edgeMat);
      group.add(bodyMesh);

      const ringMesh = new THREE.Mesh(this.photoRingGeo, edgeMat);
      ringMesh.position.set(0, 0.72, 0);
      group.add(ringMesh);

      const frontMat = new THREE.MeshBasicMaterial({
        map: frontTex,
        color: 0xd6d6d6,
        toneMapped: true,
      });
      const frontMesh = new THREE.Mesh(this.photoCardGeo, frontMat);
      frontMesh.position.z = 0.02;
      frontMesh.userData.photoIndex = index;
      group.add(frontMesh);

      const backMat = new THREE.MeshBasicMaterial({
        map: backTex,
        color: 0xd4d4d4,
        toneMapped: true,
      });
      const backMesh = new THREE.Mesh(this.photoCardGeo, backMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.z = -0.02;
      backMesh.userData.photoIndex = index;
      group.add(backMesh);

      const highlightMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(this.theme.highlightColor),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const highlightMesh = new THREE.Mesh(this.photoHighlightGeo, highlightMat);
      highlightMesh.position.z = -0.024;
      group.add(highlightMesh);

      const hNorm = 0.17 + (index / Math.max(1, total - 1)) * 0.56;
      const y = (hNorm - 0.49) * TREE_HEIGHT;
      const r = (1.0 - hNorm * 0.91) * (TREE_RADIUS + 0.36);
      const angle = index * goldenAngle;

      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      this._dummy.position.copy(treePos);
      this._dummy.lookAt(Math.cos(angle) * (r + 3), y + 0.25, Math.sin(angle) * (r + 3));
      const treeQuat = this._dummy.quaternion.clone();

      const pNeb = photoNebula[index];
      const nebulaPos = new THREE.Vector3(pNeb.pos.x, pNeb.pos.y, pNeb.pos.z);
      this._dummy.position.copy(nebulaPos);
      this._dummy.lookAt(pNeb.lookAt.x, pNeb.lookAt.y, pNeb.lookAt.z);
      const nebulaQuat = this._dummy.quaternion.clone();

      group.position.copy(this.mode === "tree" ? treePos : nebulaPos);
      group.quaternion.copy(this.mode === "tree" ? treeQuat : nebulaQuat);

      this.worldGroup.add(group);

      this.photoItems.push({
        index,
        memory,
        group,
        frontMesh,
        backMesh,
        frontMat,
        backMat,
        edgeMat,
        highlightMat,
        frontTex,
        backTex,
        treePos,
        treeQuat,
        nebulaPos,
        nebulaQuat,
        phase: index * 0.78,
      });
    });
  }

  _updatePhotoTexturesForTheme() {
    if (this.photoEdgeMat) {
      this.photoEdgeMat.color.set(this.theme.frameEdgeColor);
    }
    this.photoItems.forEach((item) => {
      const oldFront = item.frontTex;
      const oldBack = item.backTex;

      const frontTex = new THREE.CanvasTexture(createMemoryCanvas(item.memory, this.theme.frameStyle));
      frontTex.colorSpace = THREE.SRGBColorSpace;
      frontTex.anisotropy = 2;

      const backTex = new THREE.CanvasTexture(createCardBackCanvas(item.memory, this.theme.frameStyle));
      backTex.colorSpace = THREE.SRGBColorSpace;
      backTex.anisotropy = 2;

      item.frontTex = frontTex;
      item.backTex = backTex;
      item.frontMat.map = frontTex;
      item.frontMat.needsUpdate = true;
      item.backMat.map = backTex;
      item.backMat.needsUpdate = true;
      item.edgeMat.color.set(this.theme.frameEdgeColor);
      item.highlightMat.color.set(this.theme.highlightColor);

      if (oldFront) oldFront.dispose();
      if (oldBack) oldBack.dispose();
    });
  }

  _applyQualityResources() {
    const isEco = this.qualityMode === "eco";
    this.qualityProfile = getQualityProfile(this.qualityMode);
    this.useBloom = this.qualityProfile.bloom;

    if (this.useBloom) {
      this._ensureComposer();
    }
    if (this.qualityProfile.pmrem) {
      this._ensureEnvironment();
    }

    const pr = this._getTargetPixelRatio();
    this.renderer.setPixelRatio(pr);
    this.treeMaterial.uniforms.uPixelRatio.value = pr;
    this.ribbonMaterial.uniforms.uPixelRatio.value = pr;
    this.snowMaterial.uniforms.uPixelRatio.value = pr;

    this.treePoints.geometry.setDrawRange(0, isEco ? TREE_PARTICLE_ECO : TREE_PARTICLE_COUNT);
    this.ribbonPoints.geometry.setDrawRange(0, isEco ? RIBBON_PARTICLE_ECO : RIBBON_PARTICLE_COUNT);
    this.snowPoints.geometry.setDrawRange(0, isEco ? SNOW_PARTICLE_ECO : SNOW_PARTICLE_COUNT);
    this.starfield.geometry.setDrawRange(0, isEco ? STARFIELD_ECO : STARFIELD_COUNT);
    this.trailPoints.visible = !isEco;
    if (this.backdrop) this.backdrop.setEco(isEco);
    this._giftsDirty = true;
  }

  setQualityMode(nextMode, isAuto = false) {
    if (nextMode !== "high" && nextMode !== "eco") return;
    if (!isAuto) this.userLockedQuality = true;
    if (this.qualityMode === nextMode) return;

    this.qualityMode = nextMode;
    this._applyQualityResources();
    if (this.bloomPass) {
      this.bloomPass.strength = this.theme.bloom.strength;
      this.bloomPass.threshold = this.theme.bloom.threshold;
      this.bloomPass.radius = this.theme.bloom.radius;
    }

    this.onQualityChange(nextMode, isAuto);
  }

  getPerfStats() {
    const isEco = this.qualityMode === "eco";
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      qualityMode: this.qualityMode,
      bloomEnabled: this.useBloom,
      particleCount:
        (isEco ? TREE_PARTICLE_ECO + RIBBON_PARTICLE_ECO + SNOW_PARTICLE_ECO : TREE_PARTICLE_COUNT + RIBBON_PARTICLE_COUNT + SNOW_PARTICLE_COUNT),
    };
  }

  applyTheme(themeId, skipPhotoRebuild = false) {
    const next = THEMES[themeId];
    if (!next) return;
    this.themeId = themeId;
    this.theme = next;

    this.scene.background.set(next.background);
    this.scene.fog.color.set(next.fogColor);
    this.scene.fog.density = next.fogDensity;
    if (this.backdrop) this.backdrop.applyTheme(next);

    const treeColors = this.treePoints.geometry.attributes.aColor;
    for (let i = 0; i < TREE_PARTICLE_COUNT; i += 1) {
      const palette = this.particleIsCore[i] ? next.corePalette : next.treePalette;
      this._tmpColor.set(palette[i % palette.length]);
      this._tmpColor.multiplyScalar(0.86 + Math.random() * 0.28);
      treeColors.setXYZ(i, this._tmpColor.r, this._tmpColor.g, this._tmpColor.b);
    }
    treeColors.needsUpdate = true;

    this.ribbonTubeMaterial.uniforms.uColorA.value.set(next.ribbonColorA);
    this.ribbonTubeMaterial.uniforms.uColorB.value.set(next.ribbonColorB);

    const ribbonColors = this.ribbonPoints.geometry.attributes.aColor;
    for (let i = 0; i < RIBBON_PARTICLE_COUNT; i += 1) {
      this._tmpColor.set(next.ribbonPalette[i % next.ribbonPalette.length]);
      ribbonColors.setXYZ(i, this._tmpColor.r, this._tmpColor.g, this._tmpColor.b);
    }
    ribbonColors.needsUpdate = true;

    this.stageMaterial.uniforms.uFloorColor.value.set(next.floorGlowColor);
    this.stageMaterial.uniforms.uRingColor.value.set(next.ringColor);
    this.snowMaterial.uniforms.uColor.value.set(next.snowColor);
    this.snowMaterial.uniforms.uSnowSpeed.value = next.snowSpeed;
    this.trailMaterial.color.set(next.trailColor);
    this.baseLight.color.set(next.ringColor);

    // Restyle InstancedMesh ornaments
    this.ornamentInst.geometry = next.ornamentType === "octahedron" ? this.crystalGeo : this.sphereGeo;
    this.ornamentMaterial.metalness = next.ornamentMetalness;
    this.ornamentMaterial.roughness = next.ornamentRoughness;
    this.ornamentMaterial.clearcoat = next.ornamentClearcoat;
    this.ornamentMaterial.iridescence = next.ornamentIridescence;
    for (let i = 0; i < ORNAMENT_COUNT; i += 1) {
      this._tmpColor.set(next.ornamentColors[i % next.ornamentColors.length]);
      this.ornamentInst.setColorAt(i, this._tmpColor);
    }
    if (this.ornamentInst.instanceColor) this.ornamentInst.instanceColor.needsUpdate = true;

    // Restyle InstancedMesh gifts
    for (let i = 0; i < GIFT_COUNT; i += 1) {
      const pair = next.giftColors[i % next.giftColors.length];
      this._tmpColor.set(pair.box);
      this.giftBoxInst.setColorAt(i, this._tmpColor);
      this._tmpColor.set(pair.ribbon);
      this.giftBandXInst.setColorAt(i, this._tmpColor);
      this.giftBandZInst.setColorAt(i, this._tmpColor);
      this.giftBowInst.setColorAt(i * 2, this._tmpColor);
      this.giftBowInst.setColorAt(i * 2 + 1, this._tmpColor);
    }
    if (this.giftBoxInst.instanceColor) this.giftBoxInst.instanceColor.needsUpdate = true;
    if (this.giftBandXInst.instanceColor) this.giftBandXInst.instanceColor.needsUpdate = true;
    if (this.giftBandZInst.instanceColor) this.giftBandZInst.instanceColor.needsUpdate = true;
    if (this.giftBowInst.instanceColor) this.giftBowInst.instanceColor.needsUpdate = true;

    this.starMaterial.color.set(next.starColor);
    this.starMaterial.emissive.set(next.starEmissive);
    this.innerStarMat.color.set(next.starColor);
    this.flareMat.color.set(next.flareColor);
    this.ambientLight.intensity = next.ambientIntensity;
    this.keyLight.color.set(next.keyLightColor);
    this.rimLight.color.set(next.rimLightColor);

    if (this.bloomPass) {
      this.bloomPass.strength = next.bloom.strength;
      this.bloomPass.threshold = next.bloom.threshold;
      this.bloomPass.radius = next.bloom.radius;
    }

    if (this.carousel) {
      this.carousel.applyTheme(next.carousel, themeId);
    }

    if (!skipPhotoRebuild) {
      this._updatePhotoTexturesForTheme();
    }
    this.onThemeChange(next);
  }

  setMode(nextMode) {
    if (nextMode !== "tree" && nextMode !== "nebula") return;
    this.mode = nextMode;
    this.morphTarget = nextMode === "nebula" ? 1 : 0;
    if (this.backdrop) this.backdrop.triggerRipple(0, 0, 1.1);
    if (nextMode === "tree" && this.focusedIndex !== null) {
      this.closeFocusedPhoto();
    }
    this.onModeChange(nextMode);
  }

  setNebulaLayout(layoutId, silent = false) {
    this.nebulaLayoutId = layoutId;

    const treeNebAttr = this.treePoints.geometry.attributes.aNebulaPos;
    fillParticleNebulaPositions(layoutId, TREE_PARTICLE_COUNT, treeNebAttr.array);
    treeNebAttr.needsUpdate = true;

    const ribbonNebAttr = this.ribbonPoints.geometry.attributes.aNebulaPos;
    fillRibbonNebulaPositions(layoutId, RIBBON_PARTICLE_COUNT, ribbonNebAttr.array);
    ribbonNebAttr.needsUpdate = true;

    const ornNeb = computeOrnamentNebulaPositions(layoutId, ORNAMENT_COUNT);
    for (let i = 0; i < ORNAMENT_COUNT; i += 1) {
      this.ornamentData[i].nebulaPos.set(ornNeb[i].x, ornNeb[i].y, ornNeb[i].z);
    }

    const giftNeb = computeGiftNebulaPositions(layoutId, GIFT_COUNT);
    for (let i = 0; i < GIFT_COUNT; i += 1) {
      this.giftData[i].nebulaPos.set(giftNeb[i].x, giftNeb[i].y, giftNeb[i].z);
    }

    const photoNeb = computePhotoNebulaTransforms(layoutId, this.photoItems.length);
    for (let i = 0; i < this.photoItems.length; i += 1) {
      const pNeb = photoNeb[i];
      this.photoItems[i].nebulaPos.set(pNeb.pos.x, pNeb.pos.y, pNeb.pos.z);
      this._dummy.position.copy(this.photoItems[i].nebulaPos);
      this._dummy.lookAt(pNeb.lookAt.x, pNeb.lookAt.y, pNeb.lookAt.z);
      this.photoItems[i].nebulaQuat.copy(this._dummy.quaternion);
    }

    // Gentle swirl transition when switching formations while already in Nebula mode
    if (!silent && this.mode === "nebula") {
      this.morphCurrent = Math.min(this.morphCurrent, 0.56);
    }
    this.onNebulaLayoutChange(layoutId);
  }

  toggleMode() {
    this.setMode(this.mode === "tree" ? "nebula" : "tree");
  }

  toggleCarousel() {
    if (!this.carousel) return false;
    const next = !this.carousel.userVisible;
    this.carousel.setVisible(next);
    return next;
  }

  addUserPhotos(newMemories) {
    if (!newMemories || newMemories.length === 0) return;
    const hadDefaultOnly = this.memories.every((m) => !m.img);
    if (hadDefaultOnly && newMemories.length >= 4) {
      this.memories = [...newMemories];
    } else {
      this.memories = [...newMemories, ...this.memories];
    }
    this.focusedIndex = null;
    this.onPhotoChange(null);
    this._rebuildPhotoMeshes();
  }

  setMemories(memories) {
    this.memories = Array.isArray(memories) && memories.length > 0
      ? [...memories]
      : DEFAULT_MEMORIES.map((m) => ({ ...m }));
    this.focusedIndex = null;
    this.onPhotoChange(null);
    this._rebuildPhotoMeshes();
  }

  updateMemoryById(memoryId, patch) {
    if (!memoryId || !patch) return false;
    const memIdx = this.memories.findIndex((m) => m.id === memoryId);
    if (memIdx >= 0) {
      this.memories[memIdx] = { ...this.memories[memIdx], ...patch };
    }
    const itemIdx = this.photoItems.findIndex((it) => it.memory && it.memory.id === memoryId);
    if (itemIdx < 0) return memIdx >= 0;

    const item = this.photoItems[itemIdx];
    item.memory = { ...item.memory, ...patch };
    invalidateMemoryCache(memoryId);

    const oldFront = item.frontTex;
    const oldBack = item.backTex;

    const frontTex = new THREE.CanvasTexture(createMemoryCanvas(item.memory, this.theme.frameStyle));
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = 2;

    const backTex = new THREE.CanvasTexture(createCardBackCanvas(item.memory, this.theme.frameStyle));
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.anisotropy = 2;

    item.frontTex = frontTex;
    item.backTex = backTex;
    item.frontMat.map = frontTex;
    item.backMat.map = backTex;
    item.frontMat.needsUpdate = true;
    item.backMat.needsUpdate = true;

    if (oldFront) oldFront.dispose();
    if (oldBack) oldBack.dispose();

    if (this.focusedIndex === itemIdx) {
      this.onPhotoChange({
        index: itemIdx,
        total: this.photoItems.length,
        memory: item.memory,
      });
    }
    return true;
  }

  getFocusedMemoryId() {
    if (this.focusedIndex === null) return null;
    return this.photoItems[this.focusedIndex]?.memory?.id || null;
  }

  openPhotoByIndex(index) {
    if (index < 0 || index >= this.photoItems.length) return;
    if (this.focusedIndex !== null && this.focusedIndex !== index) {
      const prevItem = this.photoItems[this.focusedIndex];
      if (prevItem && prevItem.group.parent !== this.worldGroup) {
        this.worldGroup.attach(prevItem.group);
      }
    }
    this.focusedIndex = index;
    const activeItem = this.photoItems[index];
    if (activeItem && activeItem.group.parent !== this.focusScene) {
      this.focusScene.attach(activeItem.group);
    }
    this.isCardFlipped = false;
    this.cardFlipAngle = 0;
    this.onFlipChange(false);
    this.onPhotoChange({
      index,
      total: this.photoItems.length,
      memory: activeItem.memory,
    });
  }

  openFrontmostPhoto() {
    if (this.photoItems.length === 0) return;
    this.openPhotoByIndex(this.frontmostIndex);
  }

  toggleFlipFocusedPhoto() {
    if (this.focusedIndex === null) return false;
    this.isCardFlipped = !this.isCardFlipped;
    this.onFlipChange(this.isCardFlipped);
    return this.isCardFlipped;
  }

  setFocusedPhotoFlipped(flipped) {
    if (this.focusedIndex === null) return false;
    const next = Boolean(flipped);
    if (this.isCardFlipped === next) return false;
    this.isCardFlipped = next;
    this.onFlipChange(this.isCardFlipped);
    return true;
  }

  closeFocusedPhoto() {
    if (this.focusedIndex === null) return;
    const prevItem = this.photoItems[this.focusedIndex];
    if (prevItem && prevItem.group.parent !== this.worldGroup) {
      this.worldGroup.attach(prevItem.group);
    }
    this.focusedIndex = null;
    this.isCardFlipped = false;
    this.cardFlipAngle = 0;
    this.onFlipChange(false);
    this.onPhotoChange(null);
  }

  cyclePhoto(delta) {
    if (this.photoItems.length === 0) return;
    const start = this.focusedIndex !== null ? this.focusedIndex : this.frontmostIndex;
    const next = (start + delta + this.photoItems.length) % this.photoItems.length;
    this.openPhotoByIndex(next);
  }

  applyHandSteering(vx, targetTilt = 0.06, isSteering = false) {
    this.handPresent = true;
    this.handPresentUntil = performance.now() + 260;
    if (isSteering) {
      this.rotationVelocity = THREE.MathUtils.lerp(this.rotationVelocity, vx, 0.28);
      this.targetTiltX = THREE.MathUtils.lerp(this.targetTiltX, targetTilt, 0.25);
    } else {
      // Hand inside center bullseye: brake cleanly to a steady stop for easy pinching
      this.rotationVelocity *= 0.82;
      this.targetTiltX = THREE.MathUtils.lerp(this.targetTiltX, 0.06, 0.14);
    }
  }

  applyHandZoom(targetDistance) {
    this.targetCameraDistance = THREE.MathUtils.clamp(targetDistance, 6.8, 18.8);
  }

  _updateTargetViewOffset(w = this.container.clientWidth || window.innerWidth) {
    this.targetViewOffsetX =
      w > 720 && this.rightPanelInset > 0
        ? Math.min(this.rightPanelInset * 0.5, w * 0.24)
        : 0;
  }

  setRightPanelInset(px = 0) {
    this.rightPanelInset = Math.max(0, Number(px) || 0);
    this._updateTargetViewOffset();
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this._updateTargetViewOffset(w);
      if (this.viewOffsetX > 0.05) {
        this.camera.setViewOffset(w, h, this.viewOffsetX, 0, w, h);
      } else {
        this.camera.clearViewOffset();
      }
      this._lastAppliedViewOffsetX = this.viewOffsetX;
      const framing = this._getDefaultCameraFraming(w, h);
      this.camera.position.y = framing.camY;
      this._refreshFocusFraming();
      this.renderer.setSize(w, h);
      if (this.composer && this.bloomPass) {
        this.composer.setSize(w, h);
        this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }
      const pr = this._getTargetPixelRatio();
      this.renderer.setPixelRatio(pr);
      this.treeMaterial.uniforms.uPixelRatio.value = pr;
      this.ribbonMaterial.uniforms.uPixelRatio.value = pr;
      this.snowMaterial.uniforms.uPixelRatio.value = pr;
    };

    this._onVisibilityChange = () => {
      if (document.hidden) {
        this.isPaused = true;
        if (this._rafId !== null) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      } else if (this.isPaused) {
        this.isPaused = false;
        this.clock.getDelta();
        this._animate();
      }
    };

    this._onPointerDown = (e) => {
      this.isDragging = true;
      this.dragMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    this._onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerDirty = true;

      this._spawnTrailAtNDC(this.pointerNDC.x, this.pointerNDC.y);

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.rotationY += dx * 0.0068;
        this.rotationVelocity = dx * 0.0018;
        this.targetTiltX = THREE.MathUtils.clamp(this.targetTiltX + dy * 0.0028, -0.2, 0.28);
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    };

    this._onPointerUp = () => {
      if (this.isDragging && !this.dragMoved) {
        this._handleClick();
      }
      this.isDragging = false;
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this.targetCameraDistance = THREE.MathUtils.clamp(
        this.targetCameraDistance + e.deltaY * 0.0055,
        7.8,
        19.0
      );
    };

    window.addEventListener("resize", this._onResize);
    document.addEventListener("visibilitychange", this._onVisibilityChange);
    dom.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    dom.addEventListener("wheel", this._onWheel, { passive: false });
  }

  _handleClick() {
    const hitIndex = this._pickPhotoIndex();
    if (hitIndex !== null) {
      if (this.focusedIndex === hitIndex) {
        this.toggleFlipFocusedPhoto();
      } else {
        this.openPhotoByIndex(hitIndex);
      }
    } else if (this.focusedIndex !== null) {
      this.closeFocusedPhoto();
    } else if (this.backdrop && this.raycaster.ray.direction.y < -0.01) {
      const lakeY = STAGE_Y - 0.6;
      const t = (lakeY - this.raycaster.ray.origin.y) / this.raycaster.ray.direction.y;
      if (t > 0 && t < 120) {
        const hx = this.raycaster.ray.origin.x + this.raycaster.ray.direction.x * t;
        const hz = this.raycaster.ray.origin.z + this.raycaster.ray.direction.z * t;
        if (Math.hypot(hx, hz) < 26) {
          this.backdrop.triggerRipple(hx, hz, 1.0);
        }
      }
    }
  }

  _pickPhotoIndex() {
    if (this.buildActive) return null;
    this.focusScene.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const meshes = [];
    for (let i = 0; i < this.photoItems.length; i += 1) {
      const item = this.photoItems[i];
      meshes.push(item.frontMesh);
      if (this.focusedIndex === i && item.backMesh) {
        meshes.push(item.backMesh);
      }
    }
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.photoIndex;
    }
    return null;
  }

  _updateScene(dt, rawDt = dt) {
    const speedFactor = this.reducedMotion ? 0.25 : 1.0;
    this.elapsed += dt * speedFactor;

    let buildTs = BUILD_DURATION;
    let buildFront = BUILD_FRONT_END;
    let buildProgress = 1;
    if (this.buildActive) {
      this.buildTime += dt;
      buildProgress = clamp01(this.buildTime / this.buildDuration);
      buildTs = buildProgress * BUILD_DURATION;
      const sweep = easeInOutCubic(clamp01(buildTs / BUILD_SWEEP_DURATION));
      buildFront = BUILD_FRONT_START + sweep * (BUILD_FRONT_END - BUILD_FRONT_START);
      this.buildFront = buildFront;
      this.treeMaterial.uniforms.uBuild.value = buildFront;
      this.ribbonMaterial.uniforms.uBuild.value = buildFront;
      this.ribbonTubeMaterial.uniforms.uBuild.value = clamp01((buildFront - 0.04) / 0.94);
    } else {
      this.treeMaterial.uniforms.uBuild.value = BUILD_FRONT_END;
      this.ribbonMaterial.uniforms.uBuild.value = BUILD_FRONT_END;
      this.ribbonTubeMaterial.uniforms.uBuild.value = 1;
    }

    // Adaptive FPS monitor (ignore background-tab throttling spikes where rawDt >= 0.15s)
    if (!this.userLockedQuality && this.qualityMode === "high" && rawDt > 0 && rawDt < 0.15) {
      this.perfFrames += 1;
      this.perfTimeAcc += rawDt;
      if (this.perfFrames >= 60) {
        const avgFps = this.perfFrames / Math.max(0.001, this.perfTimeAcc);
        this.perfFrames = 0;
        this.perfTimeAcc = 0;
        if (avgFps < 35) {
          this.lowFpsStreak += 1;
          if (this.lowFpsStreak >= 2) this.setQualityMode("eco", true);
        } else {
          this.lowFpsStreak = 0;
        }
      }
    }

    this.morphCurrent = THREE.MathUtils.lerp(this.morphCurrent, this.morphTarget, Math.min(1, dt * 3.2));
    const easeMorph = this.morphCurrent * this.morphCurrent * (3 - 2 * this.morphCurrent);

    this.treeMaterial.uniforms.uTime.value = this.elapsed;
    this.treeMaterial.uniforms.uMorph.value = this.morphCurrent;
    this.ribbonMaterial.uniforms.uTime.value = this.elapsed;
    this.ribbonMaterial.uniforms.uMorph.value = this.morphCurrent;
    this.ribbonTubeMaterial.uniforms.uTime.value = this.elapsed;
    this.ribbonTubeMaterial.uniforms.uOpacity.value = 0.92 * (1.0 - easeMorph);
    this.ribbonTubeMesh.visible = easeMorph < 0.98;
    this.ribbonTubeMesh.scale.setScalar(1.0 + easeMorph * 0.45);

    this.stageMaterial.uniforms.uTime.value = this.elapsed;
    const stageReveal = this.buildActive ? 0.35 + 0.65 * easeOutCubic(clamp01(buildTs / 0.5)) : 1;
    this.stageMaterial.uniforms.uOpacity.value = 0.9 * (1.0 - easeMorph * 0.65) * stageReveal;
    this.snowMaterial.uniforms.uTime.value = this.elapsed;

    const globeReveal = this.buildActive
      ? easeOutCubic(clamp01((buildProgress - 0.45) / 0.5))
      : 1;
    const targetGlobe = this.theme.showSnowGlobe ? 0.92 * (1.0 - easeMorph) * globeReveal : 0.0;
    const globeLerpSpeed = this.theme.showSnowGlobe ? 3.5 : 8.0;
    this.snowGlobeMaterial.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.snowGlobeMaterial.uniforms.uOpacity.value,
      targetGlobe,
      Math.min(1, dt * globeLerpSpeed)
    );
    if (!this.theme.showSnowGlobe && this.snowGlobeMaterial.uniforms.uOpacity.value < 0.015) {
      this.snowGlobeMaterial.uniforms.uOpacity.value = 0;
    }
    this.snowGlobeMesh.visible = this.snowGlobeMaterial.uniforms.uOpacity.value > 0.01;

    const handActive = this.handPresent && performance.now() < this.handPresentUntil;
    if (!handActive) this.handPresent = false;

    if (!this.isDragging && this.focusedIndex === null) {
      this.rotationY += this.rotationVelocity;
      this.rotationVelocity *= handActive ? 0.9 : 0.94;
      if (!handActive && Math.abs(this.rotationVelocity) < 0.0011 && !this.reducedMotion) {
        this.rotationY += this.autoRotateSpeed;
      }
    } else if (this.focusedIndex !== null) {
      this.rotationVelocity *= 0.85;
    }

    this.tiltX = THREE.MathUtils.lerp(this.tiltX, this.targetTiltX, Math.min(1, dt * 5.0));
    this.worldGroup.rotation.y = this.rotationY;
    this.worldGroup.rotation.x = this.tiltX;

    this.cameraDistance = THREE.MathUtils.lerp(this.cameraDistance, this.targetCameraDistance, Math.min(1, dt * 6.0));
    this.camera.position.z = this.cameraDistance;

    // Smoothly shift frustum center left when the right-side Menu drawer is open on desktop
    this.viewOffsetX = THREE.MathUtils.lerp(this.viewOffsetX, this.targetViewOffsetX, Math.min(1, dt * 8.5));
    if (Math.abs(this.viewOffsetX - this.targetViewOffsetX) < 0.25) {
      this.viewOffsetX = this.targetViewOffsetX;
    }
    if (Math.abs(this.viewOffsetX - this._lastAppliedViewOffsetX) > 0.05) {
      const vw = this.container.clientWidth || window.innerWidth;
      const vh = this.container.clientHeight || window.innerHeight;
      if (this.viewOffsetX > 0.05) {
        this.camera.setViewOffset(vw, vh, this.viewOffsetX, 0, vw, vh);
      } else {
        this.camera.clearViewOffset();
      }
      this._lastAppliedViewOffsetX = this.viewOffsetX;
    }

    this.starfield.rotation.y = this.elapsed * 0.014;
    this.backdrop.update(this.elapsed, dt, easeMorph);

    // Update stardust trail only when visible
    if (this.trailPoints.visible) {
      const trailAttr = this.trailPoints.geometry.attributes.position;
      let trailChanged = false;
      for (let i = 0; i < TRAIL_COUNT; i += 1) {
        if (this.trailLife[i] > 0) {
          this.trailLife[i] -= dt * 1.4;
          if (this.trailLife[i] <= 0) trailAttr.setY(i, -999);
          else trailAttr.setY(i, trailAttr.getY(i) + dt * 0.45);
          trailChanged = true;
        }
      }
      if (trailChanged) trailAttr.needsUpdate = true;
    }

    // Update InstancedMesh ornaments (throttled to ~30Hz in eco mode)
    const isEco = this.qualityMode === "eco";
    this._frameCounter += 1;
    if (!isEco || this._frameCounter % 2 === 0 || (easeMorph > 0.01 && easeMorph < 0.99) || this.buildActive) {
      for (let i = 0; i < ORNAMENT_COUNT; i += 1) {
        const d = this.ornamentData[i];
        let ornamentPop = 1;
        if (this.buildActive) {
          const dNorm = d.treePos.y / TREE_HEIGHT + 0.49;
          ornamentPop = Math.max(0, easeOutBack(clamp01((buildFront - dNorm) / 0.16)));
        }
        this._dummy.position.lerpVectors(d.treePos, d.nebulaPos, easeMorph);
        this._dummy.position.y += Math.sin(this.elapsed * 1.35 + d.phase) * 0.036;
        this._dummy.rotation.set(0, this.elapsed * 0.48 * speedFactor + d.phase, 0);
        this._dummy.scale.setScalar(d.baseScale * ornamentPop);
        this._dummy.updateMatrix();
        this.ornamentInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.ornamentInst.instanceMatrix.needsUpdate = true;
    }

    // Update InstancedMesh gift boxes & bows only when morphing or dirty (zero wasted matrix math while resting)
    if (this._giftsDirty || easeMorph > 0.005 || Math.abs(easeMorph - this._lastGiftMorph) > 0.0005 || this.buildActive) {
      this._giftsDirty = false;
      this._lastGiftMorph = easeMorph;
      for (let i = 0; i < GIFT_COUNT; i += 1) {
        const g = this.giftData[i];
        let giftPop = 1;
        if (this.buildActive) {
          giftPop = Math.max(0, easeOutBack(clamp01((buildTs - (0.06 + i * 0.055)) / BUILD_GIFT_POP)));
        }
        this._dummy.position.lerpVectors(g.treePos, g.nebulaPos, easeMorph);
        if (easeMorph > 0.02) {
          this._dummy.position.y += Math.sin(this.elapsed * 1.2 + g.phase) * 0.14 * easeMorph;
        }
        this._dummy.rotation.set(0, g.baseRotY + easeMorph * this.elapsed * 0.35, 0);
        this._dummy.scale.copy(g.scale).multiplyScalar(giftPop);
        this._dummy.updateMatrix();
        this._giftParentMat.copy(this._dummy.matrix);

        this.giftBoxInst.setMatrixAt(i, this._giftParentMat);
        this.giftBandXInst.setMatrixAt(i, this._giftParentMat);
        this.giftBandZInst.setMatrixAt(i, this._giftParentMat);

        // Two bow loops positioned in gift local space
        this._bowDummy.position.set(-0.08, 0.54, 0);
        this._bowDummy.rotation.set(0, 0, 0.5);
        this._bowDummy.scale.setScalar(1);
        this._bowDummy.updateMatrix();
        this._bowLocalMat.multiplyMatrices(this._giftParentMat, this._bowDummy.matrix);
        this.giftBowInst.setMatrixAt(i * 2, this._bowLocalMat);

        this._bowDummy.position.set(0.08, 0.54, 0);
        this._bowDummy.rotation.set(0, Math.PI * 0.5, -0.5);
        this._bowDummy.updateMatrix();
        this._bowLocalMat.multiplyMatrices(this._giftParentMat, this._bowDummy.matrix);
        this.giftBowInst.setMatrixAt(i * 2 + 1, this._bowLocalMat);
      }
      this.giftBoxInst.instanceMatrix.needsUpdate = true;
      this.giftBandXInst.instanceMatrix.needsUpdate = true;
      this.giftBandZInst.instanceMatrix.needsUpdate = true;
      this.giftBowInst.instanceMatrix.needsUpdate = true;
    }

    // Star topper & volumetric lens flare
    this.starGroup.position.lerpVectors(this.starTreePos, this.starNebulaPos, easeMorph);
    this.starGroup.rotation.y = -this.rotationY + Math.sin(this.elapsed * 0.85) * 0.3;
    const starPulse = 1.0 + 0.05 * Math.sin(this.elapsed * 2.6);
    let starReveal = 1;
    let flareBurst = 0;
    if (this.buildActive) {
      const starT = clamp01((buildTs - BUILD_STAR_START) / BUILD_STAR_POP);
      starReveal = Math.max(0, easeOutBack(starT));
      flareBurst = Math.sin(Math.PI * clamp01((buildTs - BUILD_STAR_START) / (BUILD_STAR_POP * 1.6))) * 0.55;
    }
    this.starGroup.scale.setScalar(Math.max(0.0001, starPulse * (1 - easeMorph * 0.12) * starReveal));
    this.flareMat.opacity = (0.28 + 0.08 * Math.sin(this.elapsed * 2.2)) * Math.min(1, starReveal) + flareBurst;
    const flareScale = 1.6 + 0.15 * Math.sin(this.elapsed * 1.8);
    this.starFlare.scale.set(flareScale, flareScale, 1);

    // Floating Baroque Christmas carousel ring
    if (this.carousel) {
      if (this.buildActive) {
        const carT = clamp01((buildTs - BUILD_CAROUSEL_START) / BUILD_CAROUSEL_DURATION);
        this.carousel.setBuildReveal(easeOutCubic(carT));
      } else {
        this.carousel.setBuildReveal(1);
      }
      this.carousel.update(this.elapsed, dt, easeMorph);
    }

    // Throttled pointer-dirty hover raycast (~20 Hz max)
    const nowMs = performance.now();
    if (!this.isDragging && this.pointerDirty && nowMs - this.lastRaycastTime >= 50) {
      this.pointerDirty = false;
      this.lastRaycastTime = nowMs;
      this.hoveredIndex = this._pickPhotoIndex();
      this.renderer.domElement.style.cursor = this.hoveredIndex !== null ? "pointer" : "grab";
    }

    if (!isEco || this.focusedIndex !== null || this._frameCounter % 3 === 0) {
      this.worldGroup.updateMatrixWorld(true);
    }
    this.focusScene.updateMatrixWorld(true);

    // Focused photo lives in focusScene (world space) so target directly in front of camera
    this._tmpFocalLocal.set(0, this.camera.position.y + this._focusFraming.yShift, this.cameraDistance - 4.45);
    this._tmpQuat.copy(this.camera.quaternion);

    let bestZ = -Infinity;
    let bestIdx = 0;
    for (let i = 0; i < this.photoItems.length; i += 1) {
      this.photoItems[i].group.getWorldPosition(this._tmpWorld);
      if (this._tmpWorld.z > bestZ) {
        bestZ = this._tmpWorld.z;
        bestIdx = i;
      }
    }
    this.frontmostIndex = bestIdx;

    const lerpRate = Math.min(1, dt * 6.5);
    const focusedScale = this._focusFraming.scale;
    const targetFlip = this.isCardFlipped ? Math.PI : 0;
    this.cardFlipAngle = THREE.MathUtils.lerp(this.cardFlipAngle, targetFlip, Math.min(1, dt * 8.5));

    for (let i = 0; i < this.photoItems.length; i += 1) {
      const item = this.photoItems[i];
      const isFocused = this.focusedIndex === i;
      const isTargeted = this.focusedIndex === null && !this.buildActive && (this.hoveredIndex === i || this.frontmostIndex === i);
      const buildT = this.buildActive
        ? clamp01((buildTs - (item.buildDelay ?? 0)) / BUILD_PHOTO_POP)
        : 1;

      if (isFocused) {
        item.group.position.lerp(this._tmpFocalLocal, lerpRate);
        this._tmpEuler.set(0, this.cardFlipAngle, 0);
        this._tmpParallaxQuat.setFromEuler(this._tmpEuler);
        this._tmpTargetQuat.copy(this._tmpQuat).multiply(this._tmpParallaxQuat);
        item.group.quaternion.slerp(this._tmpTargetQuat, lerpRate);
        this._tmpScaleVec.setScalar(focusedScale);
        item.group.scale.lerp(this._tmpScaleVec, lerpRate);
      } else if (buildT < 1) {
        const move = easeOutCubic(buildT);
        const pop = Math.max(0, easeOutBack(buildT));
        const fromPos = item.buildFromPos || item.treePos;
        this._tmpWorld.lerpVectors(fromPos, item.treePos, move);
        item.group.position.copy(this._tmpWorld);
        this._tmpEuler.set(0, (1 - move) * 1.15, 0);
        this._tmpParallaxQuat.setFromEuler(this._tmpEuler);
        this._tmpTargetQuat.copy(item.treeQuat).multiply(this._tmpParallaxQuat);
        item.group.quaternion.copy(this._tmpTargetQuat);
        item.group.scale.setScalar(pop);
      } else {
        this._tmpWorld.lerpVectors(item.treePos, item.nebulaPos, easeMorph);
        this._tmpWorld.y += Math.sin(this.elapsed * 1.15 + item.phase) * 0.055;
        item.group.position.lerp(this._tmpWorld, lerpRate);
        item.group.quaternion.slerp(this.mode === "tree" ? item.treeQuat : item.nebulaQuat, lerpRate);
        const idleScale = this.focusedIndex !== null ? 0.85 : isTargeted ? 1.12 : 1.0;
        this._tmpScaleVec.setScalar(idleScale);
        item.group.scale.lerp(this._tmpScaleVec, lerpRate);
      }

      const targetHighlight = this.buildActive ? 0.0 : isFocused ? 0.58 : this.hoveredIndex === i ? 0.45 : isTargeted ? 0.24 : 0.0;
      item.highlightMat.opacity = THREE.MathUtils.lerp(item.highlightMat.opacity, targetHighlight, lerpRate);
    }

    if (this.buildActive && this.buildTime >= this.buildDuration) {
      this.buildActive = false;
      this.buildTime = 0;
      this.buildFront = BUILD_FRONT_END;
      this.treeMaterial.uniforms.uBuild.value = BUILD_FRONT_END;
      this.ribbonMaterial.uniforms.uBuild.value = BUILD_FRONT_END;
      this.ribbonTubeMaterial.uniforms.uBuild.value = 1;
      if (this.carousel) this.carousel.setBuildReveal(1);
      this._giftsDirty = true;
    }
  }

  _animate() {
    if (this.isPaused) return;
    this._rafId = requestAnimationFrame(() => this._animate());

    // Gentle frame pacing in eco mode (targets ~45 FPS to keep mid/low-end devices cool & responsive)
    const nowPerf = performance.now();
    if (this.qualityMode === "eco" && nowPerf - this._lastRenderTime < 20) {
      return;
    }
    this._lastRenderTime = nowPerf;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this._updateScene(dt, rawDt);
    if (this.useBloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Clear depth and render focused photo cleanly on top — zero 3D occlusion & zero bloom washout
    if (this.focusedIndex !== null) {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.focusScene, this.camera);
      this.renderer.autoClear = true;
    }
  }

  whenReady(maxWaitMs = 9000) {
    const settle = (promise) =>
      promise
        ? Promise.race([
            promise.catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, maxWaitMs)),
          ])
        : Promise.resolve();
    const nextFrames = (count) =>
      new Promise((resolve) => {
        let left = count;
        const tick = () => {
          left -= 1;
          if (left <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    return Promise.race([
      (async () => {
        await Promise.all([settle(this._composerPromise), settle(this._envPromise)]);
        await nextFrames(3);
      })(),
      new Promise((resolve) => setTimeout(resolve, maxWaitMs)),
    ]);
  }

  dispose() {
    this.isPaused = true;
    if (this._rafId !== null) cancelAnimationFrame(this._rafId);
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibilityChange);
    this.renderer.domElement.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    this.renderer.domElement.removeEventListener("wheel", this._onWheel);
    this._disposePhotoItems();
    if (this.carousel) this.carousel.dispose();
    if (this.backdrop) this.backdrop.dispose();
    if (this.envRT) this.envRT.dispose();
    this.softCircleTex.dispose();
    this.flareTex.dispose();
    this.renderer.dispose();
  }
}
