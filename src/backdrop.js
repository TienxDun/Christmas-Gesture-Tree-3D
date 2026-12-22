import * as THREE from "three";

// Immersive twilight backdrop inspired by the "code christmas tree v2" scene:
// procedural sky dome (gradient, aurora ribbons, twinkling stars, moon, shooting stars,
// layered snowy mountain ridges, pine line) + frozen reflective lake with ripples + foreground snowflakes.

const HORIZON_LIFT = 0.045;
const RIPPLE_SLOTS = 6;
const BIG_FLAKE_COUNT = 24;

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = wp.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uAurora;
  uniform float uEco;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uMountain;
  uniform vec3 uMountainSnow;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform vec3 uStar;
  uniform vec3 uMoon;
  uniform vec3 uMoonDir;
  varying vec3 vDir;

  float fall(float hi, float lo, float x) {
    return 1.0 - smoothstep(lo, hi, x);
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float segDist(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
    return length(pa - ba * h);
  }

  void main() {
    vec3 dir = normalize(vDir);
    float elev = dir.y + ${HORIZON_LIFT.toFixed(3)};
    float az = atan(dir.z, dir.x);
    float e = clamp(elev, -0.2, 1.0);

    vec3 col = mix(uZenith, uMid, fall(0.72, 0.12, e));
    col = mix(col, uHorizon, fall(0.30, 0.0, e));

    float hGrad = pow(max(0.0001, 1.0 - max(0.0, e)), 2.6);
    float warmT = sin((az + 0.8) * 0.5) * 2.2;
    float warmAz = exp(-warmT * warmT);
    col = mix(col, uGlow, hGrad * (0.22 + 0.40 * warmAz) * (1.0 + 0.35 * uMorph));

    // Two interleaved aurora ribbons (eco uses single clean ribbon to cut per-pixel noise in half)
    float bandA = sin(az * 2.6 + uTime * 0.12 + noise(vec2(az * 1.5, uTime * 0.04)) * 2.4);
    float auroraMask = smoothstep(0.05, 0.30, e) * fall(0.80, 0.26, e);
    float waveA = pow(max(0.0001, bandA * 0.5 + 0.5), 3.0);
    float waveB = 0.0;
    if (uEco < 0.5) {
      float bandB = sin(az * 4.3 - uTime * 0.09 + 1.7 + noise(vec2(az * 2.2, 7.0 + uTime * 0.05)) * 1.8);
      waveB = pow(max(0.0001, bandB * 0.5 + 0.5), 4.0) * 0.6;
    }
    vec3 auroraCol = mix(uAuroraA, uAuroraB, 0.5 + 0.5 * sin(az + uTime * 0.08));
    col += auroraCol * auroraMask * (waveA + waveB) * uAurora * (1.0 + 0.25 * uMorph);

    // Moon with soft halo
    float md = acos(clamp(dot(dir, normalize(uMoonDir)), -1.0, 1.0));
    float moonDisc = fall(0.050, 0.043, md);
    float moonHalo = exp(-md * md * 150.0) * 0.30 + exp(-md * md * 18.0) * 0.07;
    col += uMoon * (moonDisc * 0.95 + moonHalo);

    // Twinkling stars (two layers), dimmed near the moon and horizon
    float starFade = smoothstep(0.04, 0.22, elev) * (1.0 - smoothstep(0.0, 0.5, moonHalo * 3.0));
    if (elev > 0.03) {
      vec2 starUv = vec2(az * 32.0, elev * 64.0);
      vec2 cell = floor(starUv);
      vec2 gv = fract(starUv) - 0.5;
      float h = hash(cell);
      if (h > 0.962) {
        float d = length(gv);
        float tw = 0.55 + 0.45 * sin(uTime * (1.5 + h * 3.0) + h * 50.0);
        float s = fall(0.17, 0.0, d) * tw;
        col += uStar * s * starFade * 0.8;
      }
      if (uEco < 0.5) {
        vec2 starUv2 = vec2(az * 74.0, elev * 150.0);
        vec2 cell2 = floor(starUv2);
        vec2 gv2 = fract(starUv2) - 0.5;
        float h2 = hash(cell2 + 17.0);
        if (h2 > 0.985) {
          float d2 = length(gv2);
          float tw2 = 0.5 + 0.5 * sin(uTime * (2.0 + h2 * 4.0) + h2 * 80.0);
          col += uStar * fall(0.14, 0.0, d2) * tw2 * starFade * 0.42;
        }
      }
    }

    // Occasional shooting star
    float cycle = uTime / 11.0;
    float cid = floor(cycle);
    float ph = fract(cycle);
    if (uEco < 0.5 && ph < 0.1 && elev > 0.1) {
      float k = ph / 0.1;
      float sAz = (hash(vec2(cid, 1.0)) - 0.5) * 4.6;
      float sEl = 0.26 + 0.38 * hash(vec2(cid, 2.0));
      float sDir = (hash(vec2(cid, 3.0)) - 0.5) * 1.2;
      vec2 head = vec2(sAz + sDir * 0.55 * k, sEl - 0.2 * k);
      vec2 tail = head - vec2(sDir, -0.36) * 0.10;
      float sd = segDist(vec2(az, elev), tail, head);
      float streak = fall(0.012, 0.0, sd) * sin(k * 3.14159265);
      col += vec3(0.95, 0.97, 1.0) * streak * 0.9;
    }

    // Far mountain ridge with a scenic valley right behind the tree
    float valleyT = sin((az + 1.57) * 0.5) * 2.5;
    float valley = 1.0 - 0.55 * exp(-valleyT * valleyT);
    float ridgeFar =
      0.050 +
      0.090 * abs(sin(az * 1.7 + 0.4)) +
      0.045 * noise(vec2(az * 5.2, 2.3)) +
      0.025 * noise(vec2(az * 12.0, 4.1));
    ridgeFar *= valley;
    if (elev < ridgeFar) {
      float snowMask = smoothstep(ridgeFar - 0.024, ridgeFar - 0.002, elev);
      vec3 mtnFar = mix(uMountain * 1.7, uHorizon * 0.9, 0.35);
      vec3 snowTint = mix(uMountainSnow, uGlow, warmAz * 0.45);
      col = mix(mtnFar, snowTint, snowMask * 0.62);
    }

    // Nearer, darker ridge for depth
    float ridgeNear =
      0.020 +
      0.050 * abs(sin(az * 2.9 + 2.1)) +
      0.030 * noise(vec2(az * 8.0, 9.7));
    ridgeNear *= valley;
    if (elev < ridgeNear) {
      float rim = smoothstep(ridgeNear - 0.012, ridgeNear - 0.001, elev);
      col = mix(uMountain, uMountainSnow * 0.55, rim * 0.34);
    }

    // Shoreline pine silhouettes
    float pineLine = 0.010 + 0.030 * pow(max(0.0001, abs(sin(az * 24.0 + noise(vec2(az * 18.0, 1.0))))), 3.0) * valley;
    if (elev < pineLine && elev > 0.0) {
      col = mix(col, uMountain * 0.55, 0.9);
    }

    // Below horizon: continue into the lake's far colour so there is no seam
    float below = fall(0.004, -0.012, elev);
    col = mix(col, uHorizon * 0.42, below);

    col = min(col, vec3(0.78));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const LAKE_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LAKE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uEco;
  uniform vec3 uDeep;
  uniform vec3 uMidLake;
  uniform vec3 uHorizon;
  uniform vec3 uGlowA;
  uniform vec3 uGlowB;
  uniform vec4 uRipples[${RIPPLE_SLOTS}];
  varying vec3 vWorldPos;

  float fall(float hi, float lo, float x) {
    return 1.0 - smoothstep(lo, hi, x);
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float dist = length(xz);

    vec3 farCol = uHorizon * 0.42;
    vec3 col = mix(farCol, uMidLake, fall(70.0, 10.0, dist));
    col = mix(col, uDeep, fall(12.0, 1.5, dist));

    // Icy shimmer (simplified in eco to eliminate per-pixel value noise)
    float fadeEdge = fall(60.0, 4.0, dist);
    float iceNoise = 0.5;
    if (uEco < 0.5) {
      iceNoise = noise(vec2(xz.x * 0.45, xz.y * 1.8 + uTime * 0.08));
      col += uMidLake * 2.2 * iceNoise * 0.20 * fadeEdge;
    } else {
      col += uMidLake * 0.18 * fadeEdge;
    }

    // Warm / cool glow pooling beneath the tree
    float corePool = exp(-dist * dist * 0.22);
    float midPool = exp(-dist * dist * 0.04);
    col += mix(uGlowA, uGlowB, 0.45 + 0.3 * uMorph) * corePool * (0.34 + 0.24 * uMorph);
    col += uGlowA * midPool * 0.12;

    // Mirror streak stretching toward the viewer (simplified in eco)
    if (uEco < 0.5) {
      float streak = exp(-abs(xz.x) * 0.40) * smoothstep(0.0, 3.5, xz.y) * fall(30.0, 4.0, xz.y);
      float streakWave = 0.72 + 0.28 * sin(xz.y * 3.8 - uTime * 1.2 + iceNoise * 2.5);
      col += mix(uGlowA, uGlowB, 0.5) * streak * streakWave * 0.12;
    }

    // Permanent concentric halo around the stage
    float baseRing = sin(dist * 5.2 - uTime * 1.85) * 0.5 + 0.5;
    float baseMask = exp(-abs(dist - 3.1) * 0.55);
    col += mix(uGlowA, uGlowB, 0.3) * pow(max(0.0001, baseRing), 5.0) * baseMask * 0.26;

    // Ice glints (skipped in eco mode to save fragment shader cycles on weak GPUs)
    if (uEco < 0.5) {
      vec2 gcell = floor(xz * 2.2);
      float gh = hash(gcell);
      if (gh > 0.975) {
        vec2 gl = fract(xz * 2.2) - 0.5;
        float tw = 0.5 + 0.5 * sin(uTime * (1.2 + gh * 3.0) + gh * 40.0);
        col += uGlowB * fall(0.22, 0.0, length(gl)) * tw * 0.22 * fadeEdge;
      }
    }

    // Interactive ripples: vec4(x, z, radius, alpha)
    float rippleEnergy = 0.0;
    for (int k = 0; k < ${RIPPLE_SLOTS}; k++) {
      vec4 rp = uRipples[k];
      if (rp.w > 0.004) {
        float rd = length(xz - rp.xy);
        float rdA = (rd - rp.z) * 3.2;
        float rdB = (rd - max(0.0, rp.z - 0.6)) * 4.2;
        float ring = exp(-rdA * rdA);
        float echo = exp(-rdB * rdB) * 0.45;
        rippleEnergy += (ring + echo) * rp.w;
      }
    }
    col += mix(uGlowA, uGlowB, 0.6) * min(1.4, rippleEnergy) * 0.55;

    col = min(col, vec3(0.78));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function hexToVec(hex) {
  return new THREE.Color(hex);
}

function createSnowflakeTexture(size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const c = size / 2;
  ctx.translate(c, c);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = size * 0.035;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -c * 0.86);
    ctx.stroke();
    ctx.lineWidth = size * 0.022;
    for (const t of [0.42, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(0, -c * t);
      ctx.lineTo(-c * 0.2 * (1.15 - t), -c * (t + 0.16 * (1.15 - t)));
      ctx.moveTo(0, -c * t);
      ctx.lineTo(c * 0.2 * (1.15 - t), -c * (t + 0.16 * (1.15 - t)));
      ctx.stroke();
    }
    ctx.restore();
  }
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, c * 0.5);
  glow.addColorStop(0, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.5, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Backdrop {
  constructor(scene, theme, lakeY) {
    this.scene = scene;
    this.lakeY = lakeY;
    this.eco = false;
    this.ripples = Array.from({ length: RIPPLE_SLOTS }, () => ({ x: 0, z: 0, r: 0, a: 0 }));
    this.rippleArray = Array.from({ length: RIPPLE_SLOTS }, () => new THREE.Vector4(0, 0, 0, 0));
    this.nextRipple = 0;
    this.morphSmooth = 0;

    this._buildSky(theme);
    this._buildLake(theme);
    this._buildBigFlakes();
    this.applyTheme(theme);
  }

  _buildSky() {
    this.skyUniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uAurora: { value: 0.12 },
      uEco: { value: 0 },
      uZenith: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uMountain: { value: new THREE.Color() },
      uMountainSnow: { value: new THREE.Color() },
      uAuroraA: { value: new THREE.Color() },
      uAuroraB: { value: new THREE.Color() },
      uStar: { value: new THREE.Color() },
      uMoon: { value: new THREE.Color() },
      uMoonDir: { value: new THREE.Vector3(-0.78, 0.22, -0.58) },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(96, 40, 24), mat);
    this.skyMesh.renderOrder = -20;
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);
  }

  _buildLake() {
    this.lakeUniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uEco: { value: 0 },
      uDeep: { value: new THREE.Color() },
      uMidLake: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlowA: { value: new THREE.Color() },
      uGlowB: { value: new THREE.Color() },
      uRipples: { value: this.rippleArray },
    };
    const geo = new THREE.PlaneGeometry(260, 260, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: LAKE_VERT,
      fragmentShader: LAKE_FRAG,
      uniforms: this.lakeUniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.lakeMesh = new THREE.Mesh(geo, mat);
    this.lakeMesh.position.y = this.lakeY;
    this.lakeMesh.renderOrder = -10;
    this.lakeMesh.frustumCulled = false;
    this.scene.add(this.lakeMesh);
  }

  _buildBigFlakes() {
    this.flakeTexture = createSnowflakeTexture(128);
    const positions = new Float32Array(BIG_FLAKE_COUNT * 3);
    this.flakeData = [];
    for (let i = 0; i < BIG_FLAKE_COUNT; i += 1) {
      const d = {
        x: (Math.random() - 0.5) * 26,
        y: this.lakeY + Math.random() * 15,
        z: -8 + Math.random() * 18,
        vy: 0.28 + Math.random() * 0.4,
        sway: Math.random() * Math.PI * 2,
        swayAmp: 0.25 + Math.random() * 0.55,
      };
      this.flakeData.push(d);
      positions[i * 3] = d.x;
      positions[i * 3 + 1] = d.y;
      positions[i * 3 + 2] = d.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.flakeMaterial = new THREE.PointsMaterial({
      map: this.flakeTexture,
      color: 0xdff2ff,
      size: 0.85,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.flakePoints = new THREE.Points(geo, this.flakeMaterial);
    this.flakePoints.frustumCulled = false;
    this.flakePoints.renderOrder = 9;
    this.scene.add(this.flakePoints);
  }

  applyTheme(theme) {
    const b = theme.backdrop;
    if (!b) return;
    const su = this.skyUniforms;
    su.uZenith.value.set(b.skyZenith);
    su.uMid.value.set(b.skyMid);
    su.uHorizon.value.set(b.skyHorizon);
    su.uGlow.value.set(b.skyGlow);
    su.uMountain.value.set(b.mountain);
    su.uMountainSnow.value.set(b.mountainSnow);
    su.uAuroraA.value.set(b.auroraA);
    su.uAuroraB.value.set(b.auroraB);
    su.uStar.value.set(b.starColor);
    su.uMoon.value.set(b.moonColor);
    su.uAurora.value = b.auroraStrength;

    const lu = this.lakeUniforms;
    lu.uDeep.value.set(b.lakeDeep);
    lu.uMidLake.value.set(b.lakeMid);
    lu.uHorizon.value.set(b.skyHorizon);
    lu.uGlowA.value.set(b.lakeGlowA);
    lu.uGlowB.value.set(b.lakeGlowB);

    this.flakeMaterial.color.set(theme.snowColor || "#dff2ff");
    this.triggerRipple(0, 0, 1.0);
  }

  triggerRipple(x = 0, z = 0, strength = 1) {
    const slot = this.ripples[this.nextRipple];
    this.nextRipple = (this.nextRipple + 1) % RIPPLE_SLOTS;
    slot.x = x;
    slot.z = z;
    slot.r = 0.6;
    slot.a = Math.min(1, 0.55 + 0.45 * strength);
  }

  setEco(isEco) {
    this.eco = Boolean(isEco);
    this.flakePoints.visible = !this.eco;
    const val = this.eco ? 1 : 0;
    this.skyUniforms.uEco.value = val;
    this.lakeUniforms.uEco.value = val;
  }

  update(elapsed, dt, morph) {
    this.morphSmooth += (morph - this.morphSmooth) * Math.min(1, dt * 2.5);
    this.skyUniforms.uTime.value = elapsed;
    this.skyUniforms.uMorph.value = this.morphSmooth;
    this.lakeUniforms.uTime.value = elapsed;
    this.lakeUniforms.uMorph.value = this.morphSmooth;

    for (let i = 0; i < RIPPLE_SLOTS; i += 1) {
      const rp = this.ripples[i];
      if (rp.a > 0.004) {
        rp.r += dt * 4.2;
        rp.a *= Math.exp(-dt * 0.95);
        if (rp.r > 34) rp.a = 0;
      }
      this.rippleArray[i].set(rp.x, rp.z, rp.r, rp.a);
    }

    if (!this.eco) {
      const attr = this.flakePoints.geometry.attributes.position;
      const arr = attr.array;
      const top = this.lakeY + 15;
      for (let i = 0; i < BIG_FLAKE_COUNT; i += 1) {
        const d = this.flakeData[i];
        d.y -= d.vy * dt;
        d.sway += dt * 0.6;
        if (d.y < this.lakeY) d.y = top;
        arr[i * 3] = d.x + Math.sin(d.sway) * d.swayAmp;
        arr[i * 3 + 1] = d.y;
        arr[i * 3 + 2] = d.z + Math.cos(d.sway * 0.8) * d.swayAmp * 0.6;
      }
      attr.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.skyMesh, this.lakeMesh, this.flakePoints);
    this.skyMesh.geometry.dispose();
    this.skyMesh.material.dispose();
    this.lakeMesh.geometry.dispose();
    this.lakeMesh.material.dispose();
    this.flakePoints.geometry.dispose();
    this.flakeMaterial.dispose();
    this.flakeTexture.dispose();
  }
}

export { hexToVec };
