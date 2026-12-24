import * as THREE from "three";

const CAROUSEL_RADIUS = 3.25;
const INNER_RADIUS = 2.95;
const CANOPY_HEIGHT = 0.54;
const ANIMAL_COUNT = 8;
const FINIAL_COUNT = 16;
const BULB_COUNT = 32;

const canopyCanvasCache = new Map();

function drawStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawBaroqueGem(ctx, cx, cy, r, bezelColor, gemColor, archColor) {
  ctx.save();
  // Scalloped ivory baroque cartouche arch behind gem
  ctx.fillStyle = archColor;
  ctx.strokeStyle = bezelColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - r * 2.55, cy + r * 1.45);
  ctx.quadraticCurveTo(cx - r * 2.35, cy - r * 1.1, cx - r * 0.9, cy - r * 1.45);
  ctx.quadraticCurveTo(cx, cy - r * 2.2, cx + r * 0.9, cy - r * 1.45);
  ctx.quadraticCurveTo(cx + r * 2.35, cy - r * 1.1, cx + r * 2.55, cy + r * 1.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner delicate scroll ring
  ctx.strokeStyle = bezelColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
  ctx.stroke();

  // Embossed jewel cabochon with soft radial glint
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 0.95);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.28, gemColor);
  grad.addColorStop(1, "#1e0c12");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.72, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = bezelColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
}

function getCanopyCanvas(palette, cacheKey) {
  if (canopyCanvasCache.has(cacheKey)) {
    return canopyCanvasCache.get(cacheKey);
  }

  const w = 1024;
  const h = 192;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // 1. Base jewel-toned panel band
  ctx.fillStyle = palette.panel;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical satin sheen gradient
  const bandGrad = ctx.createLinearGradient(0, 0, 0, h);
  bandGrad.addColorStop(0, "rgba(0,0,0,0.28)");
  bandGrad.addColorStop(0.35, "rgba(255,255,255,0.08)");
  bandGrad.addColorStop(0.7, "rgba(0,0,0,0.12)");
  bandGrad.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Upper & lower crimson/berry trim ribbons
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 0, w, 28);
  ctx.fillRect(0, h - 38, w, 38);

  // 3. Lower scalloped arch molding
  ctx.fillStyle = palette.panel;
  for (let i = 0; i < 16; i += 1) {
    const sx = (i + 0.5) * (w / 16);
    ctx.beginPath();
    ctx.arc(sx, h - 38, w / 34, 0, Math.PI, false);
    ctx.fill();
  }

  // 4. Metallic gold filigree border stripes
  ctx.strokeStyle = palette.filigree;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(w, 28);
  ctx.moveTo(0, 38);
  ctx.lineTo(w, 38);
  ctx.moveTo(0, h - 38);
  ctx.lineTo(w, h - 38);
  ctx.stroke();

  // Subtle festive dots along lower trim
  ctx.fillStyle = palette.filigree;
  for (let i = 0; i < 32; i += 1) {
    const dx = (i + 0.5) * (w / 32);
    ctx.beginPath();
    ctx.arc(dx, h - 16, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Alternating star panels & ornate baroque jewel cartouches (2 repeats per tile -> 8 around ring)
  const tileUnits = 2;
  const unitW = w / tileUnits;
  for (let i = 0; i < tileUnits; i += 1) {
    const base = i * unitW;

    // Star panel on left half
    const starCx = base + unitW * 0.25;
    const midY = (h - 10) * 0.5;
    ctx.strokeStyle = palette.filigree;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(base + 34, 52, unitW * 0.5 - 68, h - 106);
    drawStar(ctx, starCx, midY, 26, 11, palette.filigree);
    drawStar(ctx, starCx - 66, midY, 11, 4.5, palette.arch);
    drawStar(ctx, starCx + 66, midY, 11, 4.5, palette.arch);

    // Baroque arch + jewel cabochon on right half
    drawBaroqueGem(ctx, base + unitW * 0.75, midY + 4, 28, palette.filigree, palette.gem, palette.arch);
  }

  canopyCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function createReindeerBodyGeometry() {
  // Sculpted galloping carousel reindeer/horse silhouette facing +X
  const sh = new THREE.Shape();
  // Tail tip
  sh.moveTo(-0.48, 0.14);
  sh.quadraticCurveTo(-0.43, 0.22, -0.34, 0.18);
  // Back / croup curving to saddle & withers
  sh.bezierCurveTo(-0.18, 0.24, 0.04, 0.19, 0.18, 0.22);
  // Proud arched neck
  sh.bezierCurveTo(0.28, 0.3, 0.32, 0.44, 0.38, 0.52);
  // Ear
  sh.lineTo(0.34, 0.6);
  sh.lineTo(0.42, 0.56);
  // Forehead & snout
  sh.lineTo(0.57, 0.47);
  sh.quadraticCurveTo(0.6, 0.42, 0.54, 0.39);
  sh.lineTo(0.45, 0.41);
  // Throat & chest
  sh.bezierCurveTo(0.38, 0.34, 0.38, 0.18, 0.34, 0.05);
  // Prancing front leg (extended forward & tucked)
  sh.lineTo(0.5, -0.06);
  sh.lineTo(0.56, -0.2);
  sh.lineTo(0.5, -0.23);
  sh.lineTo(0.41, -0.1);
  sh.lineTo(0.27, -0.04);
  // Second front leg
  sh.lineTo(0.31, -0.22);
  sh.lineTo(0.25, -0.24);
  sh.lineTo(0.18, -0.05);
  // Graceful belly curve
  sh.bezierCurveTo(0.05, -0.08, -0.14, -0.06, -0.24, -0.01);
  // Hind legs sweeping back dynamically
  sh.lineTo(-0.34, -0.22);
  sh.lineTo(-0.4, -0.2);
  sh.lineTo(-0.32, 0.02);
  sh.lineTo(-0.48, -0.14);
  sh.lineTo(-0.54, -0.11);
  sh.lineTo(-0.39, 0.09);
  sh.quadraticCurveTo(-0.46, 0.1, -0.48, 0.14);
  sh.closePath();

  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.028,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

function createSaddleGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.18, 0.02);
  s.lineTo(-0.15, 0.21);
  s.quadraticCurveTo(0.0, 0.19, 0.15, 0.21);
  s.lineTo(0.18, 0.02);
  s.quadraticCurveTo(0.0, 0.06, -0.18, 0.02);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.19,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createAntlerGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.02, 0);
  s.lineTo(0.02, 0);
  s.lineTo(0.04, 0.1);
  s.lineTo(0.11, 0.14);
  s.lineTo(0.1, 0.17);
  s.lineTo(0.03, 0.14);
  s.lineTo(0.01, 0.24);
  s.lineTo(-0.02, 0.24);
  s.lineTo(-0.01, 0.16);
  s.lineTo(-0.08, 0.21);
  s.lineTo(-0.1, 0.18);
  s.lineTo(-0.02, 0.11);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

const DEFAULT_CAROUSEL_PALETTE = {
  panel: "#13593e",
  trim: "#8c1f29",
  filigree: "#e2be6b",
  arch: "#e8dec6",
  gem: "#b82432",
  coat: "#d9cdb8",
  saddle: "#96222c",
  antler: "#dfb55a",
  bulb: "#ffe2a0",
};

export class CarouselRing {
  constructor(palette, themeId = "luxury-gold") {
    const safePalette = palette || DEFAULT_CAROUSEL_PALETTE;
    this.group = new THREE.Group();
    this.group.position.y = 4.85;
    this.userVisible = true;
    this.buildReveal = 1;
    this.currentScale = 1;
    this.currentOpacity = 1;

    this._dummy = new THREE.Object3D();
    this._animalMat = new THREE.Matrix4();
    this._subDummy = new THREE.Object3D();
    this._subMat = new THREE.Matrix4();

    this.fasciaTexture = null;

    this._buildCanopy(safePalette, themeId);
    this._buildAnimals(safePalette);
    this.applyTheme(safePalette, themeId);
  }

  _buildCanopy(palette, themeId) {
    this.fasciaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.12,
      side: THREE.FrontSide,
    });

    this.innerLiningMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.trim),
      roughness: 0.55,
      metalness: 0.2,
      side: THREE.BackSide,
    });

    this.trimMetalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.filigree),
      roughness: 0.26,
      metalness: 0.85,
    });

    this.bulbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.bulb),
      emissive: new THREE.Color(palette.bulb),
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Outer Baroque fascia cylinder
    const outerGeo = new THREE.CylinderGeometry(CAROUSEL_RADIUS, CAROUSEL_RADIUS, CANOPY_HEIGHT, 56, 1, true);
    this.outerFascia = new THREE.Mesh(outerGeo, this.fasciaMat);
    this.group.add(this.outerFascia);

    // Inner lining
    const innerGeo = new THREE.CylinderGeometry(INNER_RADIUS, INNER_RADIUS, CANOPY_HEIGHT, 48, 1, true);
    this.innerLining = new THREE.Mesh(innerGeo, this.innerLiningMat);
    this.group.add(this.innerLining);

    // Upper roof rim & underside soffit
    const topRingGeo = new THREE.RingGeometry(INNER_RADIUS - 0.04, CAROUSEL_RADIUS + 0.05, 56);
    topRingGeo.rotateX(-Math.PI / 2);
    this.topRing = new THREE.Mesh(topRingGeo, this.trimMetalMat);
    this.topRing.position.y = CANOPY_HEIGHT * 0.5;
    this.group.add(this.topRing);

    const botRingGeo = new THREE.RingGeometry(INNER_RADIUS, CAROUSEL_RADIUS + 0.02, 56);
    botRingGeo.rotateX(Math.PI / 2);
    this.botRing = new THREE.Mesh(botRingGeo, this.innerLiningMat);
    this.botRing.position.y = -CANOPY_HEIGHT * 0.5;
    this.group.add(this.botRing);

    // Upper & lower gilded torus moldings
    const torusGeo = new THREE.TorusGeometry(CAROUSEL_RADIUS + 0.02, 0.044, 10, 64);
    torusGeo.rotateX(Math.PI / 2);
    const topTorus = new THREE.Mesh(torusGeo, this.trimMetalMat);
    topTorus.position.y = CANOPY_HEIGHT * 0.5;
    const botTorus = new THREE.Mesh(torusGeo, this.trimMetalMat);
    botTorus.position.y = -CANOPY_HEIGHT * 0.5;
    this.group.add(topTorus, botTorus);

    // 16 gilded crown finials along upper rim (1 draw call)
    const finialGeo = new THREE.OctahedronGeometry(0.085, 0);
    finialGeo.scale(0.7, 1.35, 0.7);
    this.finialInst = new THREE.InstancedMesh(finialGeo, this.trimMetalMat, FINIAL_COUNT);
    for (let i = 0; i < FINIAL_COUNT; i += 1) {
      const a = (i / FINIAL_COUNT) * Math.PI * 2;
      this._dummy.position.set(
        Math.cos(a) * (CAROUSEL_RADIUS + 0.01),
        CANOPY_HEIGHT * 0.5 + 0.12,
        Math.sin(a) * (CAROUSEL_RADIUS + 0.01)
      );
      this._dummy.rotation.set(0, -a, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      this.finialInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.finialInst.instanceMatrix.needsUpdate = true;
    this.group.add(this.finialInst);

    // 32 warm marquee fairy bulbs lining lower rim (1 draw call)
    const bulbGeo = new THREE.SphereGeometry(0.042, 8, 8);
    this.bulbInst = new THREE.InstancedMesh(bulbGeo, this.bulbMat, BULB_COUNT);
    for (let i = 0; i < BULB_COUNT; i += 1) {
      const a = (i / BULB_COUNT) * Math.PI * 2;
      this._dummy.position.set(
        Math.cos(a) * (CAROUSEL_RADIUS + 0.025),
        -CANOPY_HEIGHT * 0.5 - 0.025,
        Math.sin(a) * (CAROUSEL_RADIUS + 0.025)
      );
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      this.bulbInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.bulbInst.instanceMatrix.needsUpdate = true;
    this.group.add(this.bulbInst);

    void themeId;
  }

  _buildAnimals(palette) {
    this.coatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.coat),
      roughness: 0.42,
      metalness: 0.12,
    });
    this.saddleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.saddle),
      roughness: 0.5,
      metalness: 0.22,
    });
    this.antlerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.antler),
      roughness: 0.28,
      metalness: 0.82,
    });

    const bodyGeo = createReindeerBodyGeometry();
    const saddleGeo = createSaddleGeometry();
    const antlerGeo = createAntlerGeometry();
    const rodGeo = new THREE.CylinderGeometry(0.017, 0.017, 1.48, 6);

    this.animalInst = new THREE.InstancedMesh(bodyGeo, this.coatMat, ANIMAL_COUNT);
    this.saddleInst = new THREE.InstancedMesh(saddleGeo, this.saddleMat, ANIMAL_COUNT);
    this.antlerInst = new THREE.InstancedMesh(antlerGeo, this.antlerMat, ANIMAL_COUNT * 2);
    this.rodInst = new THREE.InstancedMesh(rodGeo, this.trimMetalMat, ANIMAL_COUNT);

    this.animalInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.saddleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.antlerInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rodInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.group.add(this.animalInst, this.saddleInst, this.antlerInst, this.rodInst);
  }

  applyTheme(palette, themeId) {
    if (!palette) return;
    const oldTex = this.fasciaTexture;
    const canvas = getCanopyCanvas(palette, themeId);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 2;

    this.fasciaTexture = tex;
    this.fasciaMat.map = tex;
    this.fasciaMat.needsUpdate = true;
    if (oldTex) oldTex.dispose();

    this.innerLiningMat.color.set(palette.trim);
    this.trimMetalMat.color.set(palette.filigree);
    this.bulbMat.color.set(palette.bulb);
    this.bulbMat.emissive.set(palette.bulb);
    this.coatMat.color.set(palette.coat);
    this.saddleMat.color.set(palette.saddle);
    this.antlerMat.color.set(palette.antler);
  }

  setVisible(visible) {
    this.userVisible = Boolean(visible);
  }

  setBuildReveal(value) {
    this.buildReveal = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
  }

  update(elapsed, dt, easeMorph = 0) {
    const targetScale = this.userVisible ? 1 + easeMorph * 0.42 : 0.8;
    const isShown = this.userVisible && easeMorph < 0.9 && this.buildReveal > 0.001;
    this.group.visible = isShown;
    if (!isShown) return;

    this.currentScale = THREE.MathUtils.lerp(this.currentScale, targetScale, Math.min(1, dt * 4.5));
    this.group.scale.setScalar(this.currentScale * this.buildReveal);

    // Gentle steady carousel rotation (opposite ambient feel adds depth!)
    this.group.rotation.y = elapsed * 0.28;

    const rideR = (CAROUSEL_RADIUS + INNER_RADIUS) * 0.5;
    for (let i = 0; i < ANIMAL_COUNT; i += 1) {
      const a = (i / ANIMAL_COUNT) * Math.PI * 2;
      const px = Math.cos(a) * rideR;
      const pz = Math.sin(a) * rideR;
      const bob = Math.sin(elapsed * 2.3 + i * 0.95) * 0.14;
      const pitch = Math.cos(elapsed * 2.3 + i * 0.95) * 0.06;
      const animalY = -1.5 + bob;

      // Face tangent forward (+X local rotated onto (-sin a, 0, cos a))
      const yaw = -a - Math.PI * 0.5;

      // Brass suspension rod hanging from canopy soffit down through saddle
      this._dummy.position.set(px, -CANOPY_HEIGHT * 0.5 - 0.68, pz);
      this._dummy.rotation.set(0, yaw, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      this.rodInst.setMatrixAt(i, this._dummy.matrix);

      // Reindeer body
      this._dummy.position.set(px, animalY, pz);
      this._dummy.rotation.set(0, yaw, pitch);
      this._dummy.scale.setScalar(0.94);
      this._dummy.updateMatrix();
      this._animalMat.copy(this._dummy.matrix);
      this.animalInst.setMatrixAt(i, this._animalMat);

      // Saddle blanket anchored on reindeer back
      this._subDummy.position.set(-0.04, 0.06, 0);
      this._subDummy.rotation.set(0, 0, 0);
      this._subDummy.scale.setScalar(1);
      this._subDummy.updateMatrix();
      this._subMat.multiplyMatrices(this._animalMat, this._subDummy.matrix);
      this.saddleInst.setMatrixAt(i, this._subMat);

      // Twin golden antlers on reindeer head
      this._subDummy.position.set(0.35, 0.44, 0.06);
      this._subDummy.rotation.set(-0.18, 0.25, -0.1);
      this._subDummy.scale.setScalar(1);
      this._subDummy.updateMatrix();
      this._subMat.multiplyMatrices(this._animalMat, this._subDummy.matrix);
      this.antlerInst.setMatrixAt(i * 2, this._subMat);

      this._subDummy.position.set(0.35, 0.44, -0.06);
      this._subDummy.rotation.set(0.18, -0.25, -0.1);
      this._subDummy.scale.setScalar(1);
      this._subDummy.updateMatrix();
      this._subMat.multiplyMatrices(this._animalMat, this._subDummy.matrix);
      this.antlerInst.setMatrixAt(i * 2 + 1, this._subMat);
    }

    this.rodInst.instanceMatrix.needsUpdate = true;
    this.animalInst.instanceMatrix.needsUpdate = true;
    this.saddleInst.instanceMatrix.needsUpdate = true;
    this.antlerInst.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    if (this.fasciaTexture) this.fasciaTexture.dispose();
    this.fasciaMat.dispose();
    this.innerLiningMat.dispose();
    this.trimMetalMat.dispose();
    this.bulbMat.dispose();
    this.coatMat.dispose();
    this.saddleMat.dispose();
    this.antlerMat.dispose();
  }
}
