// Three.js presentation layer: renderer, sky/lighting rig, stage construction and real-time sync from GameSim.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ROOF_Y,
  ROOF_START_X,
  ROOF_TOTAL_LEN,
  ROOF_CARS,
  INTERIOR_CARS,
  INTERIOR_TOTAL_LEN,
  INTERIOR_EXIT_X,
  FLOOR_Y,
  CAR_LEN,
  CAR_GAP,
  PITCH,
  STRAP_BAR_Y,
  ENGINE,
  MOVE_SPEED,
  BRIDGE_TUNING,
  roofCarStart,
  globalProgressAt,
} from '../game/constants.js';
import { generateLevel } from '../game/level.js';
import { Rng, hashSeed } from '../game/rng.js';
import {
  std,
  boxMesh,
  mesh,
  glowSprite,
  createCoach,
  createRearDeck,
  createLocomotive,
  createHatchSign,
  createPickupAssets,
  createChoripan,
  createMate,
  createKey,
  createBolt,
  createNut,
  createGhost,
  createChimango,
  poseChimango,
  createCart,
  createStrap,
  createCharacterAssets,
  createHero,
  createRojo,
  poseCharacter,
  createEngineCab,
  CHAR_SCALE,
} from './models.js';
import {
  makeCoachSideTextures,
  makeLocoSideTextures,
  makeInteriorWallTexture,
  makeGantrySignTexture,
  makeHatchSignTexture,
  makeDiamondPlateTexture,
  makeCarpetTexture,
  makeBallastTexture,
  makeHazardStripeTexture,
  makeGaugeTexture,
  makeWindshieldTexture,
  makeBrakeSignTexture,
  glowTexture,
  softDotTexture,
} from './textures.js';
import { addBridgeLayer, buildBackdrop, sampleEnvironment, updateStationBoards } from './backdrop.js';
import { TRAVEL_SPEED, layerOrigin, trainSpeedFor, wrap } from './travel.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform vec3 uSunDir;
  uniform float uSunSize;
  uniform float uStars;
  uniform float uClouds;
  uniform float uTime;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return v;
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.26, pow(max(h, 0.0), 0.55)));
    col = mix(col, uBottom, smoothstep(0.0, -0.3, h));

    vec3 sd = normalize(uSunDir);
    float sdot = max(dot(d, sd), 0.0);

    // stars
    if (uStars > 0.01 && h > 0.015) {
      vec2 sp = d.xz / (h + 0.28) * 42.0;
      vec2 cell = floor(sp);
      vec2 f = fract(sp) - 0.5;
      float rnd = hash21(cell);
      float star = smoothstep(0.075, 0.0, length(f)) * step(0.9, rnd);
      float tw = 0.65 + 0.35 * sin(uTime * 2.2 + rnd * 55.0);
      col += vec3(0.82, 0.9, 1.0) * star * tw * uStars * smoothstep(0.015, 0.16, h) * 1.55;
    }

    // stylised wispy clouds (behind the sun)
    if (uClouds > 0.01 && h > -0.02) {
      vec2 cp = d.xz / (h + 0.24) * 0.62 + vec2(uTime * 0.013, 0.0);
      float c = fbm(cp * 1.35);
      float band = smoothstep(0.022, 0.07, h) * (1.0 - smoothstep(0.13, 0.27, h));
      float mask = smoothstep(0.57, 0.8, c) * band * uClouds;
      vec3 ccol = mix(uCloudColor, uSunColor, 0.1 + 0.2 * pow(sdot, 6.0));
      ccol = mix(ccol, uTop, 0.2 + smoothstep(0.14, 0.3, h) * 0.2);
      ccol *= 0.82;
      col = mix(col, ccol, mask * 0.6);
    }

    // sun or moon in front of the clouds: uSunSize is the angular radius in radians
    float ang = acos(clamp(sdot, 0.0, 1.0));
    float disc = 1.0 - smoothstep(uSunSize * 0.86, uSunSize, ang);
    float halo = exp(-ang * 13.0) * 0.66 + exp(-ang * 3.0) * 0.22;
    col += uSunColor * halo;
    vec3 hot = mix(uSunColor, vec3(1.0, 0.84, 0.58), 0.16) * 1.16;
    col = mix(col, hot, disc);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class GameView {
  constructor({ canvas, quality = 'auto' }) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xf0b36f, 44, 185);

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 500);
    this.camera.position.set(8, 8.4, 13);
    this.scene.add(this.camera);

    // environment reflections for metals
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose?.();
    pmrem.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.36;

    // lights
    this.hemi = new THREE.HemisphereLight('#bfe2ff', '#8b6b47', 1.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff0c4', 3.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -19;
    sc.right = 19;
    sc.top = 15;
    sc.bottom = -11;
    sc.near = 1;
    sc.far = 70;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.fill = new THREE.DirectionalLight('#b8d8ff', 0.4);
    this.fill.position.set(5, 6, 10);
    this.scene.add(this.fill);
    this.pointA = new THREE.PointLight('#ffd7a3', 0, 19, 2);
    this.pointB = new THREE.PointLight('#ffbe8a', 0, 19, 2);
    this.scene.add(this.pointA, this.pointB);

    // sky dome
    this.skyUniforms = {
      uTop: { value: new THREE.Color('#1d4a94') },
      uHorizon: { value: new THREE.Color('#ffc27a') },
      uBottom: { value: new THREE.Color('#f2a05e') },
      uSunColor: { value: new THREE.Color('#fff0c4') },
      uCloudColor: { value: new THREE.Color('#ffd7bd') },
      uSunDir: { value: new THREE.Vector3(-0.34, 0.28, -0.9).normalize() },
      uSunSize: { value: 0.032 },
      uStars: { value: 0 },
      uClouds: { value: 0.7 },
      uTime: { value: 0 },
    };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
      }),
    );
    this.sky.renderOrder = -100;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    // post-processing
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.32, 0.5, 1.0);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    // world state
    this.world = null;
    this.assets = null;
    this.runtime = {};
    this.levelRef = null;
    this.simRef = null;
    this.attractLevel = null;
    this.mode = 'attract';
    this.stage = 'roof';
    this.time = 0;
    this.shakeTime = 0;
    this.trauma = 0;
    this.reduceShake = false;
    this.cutscene = null;
    this.focusX = 0;
    this.camPos = new THREE.Vector3(8, 8.4, 13);
    this.camLook = new THREE.Vector3(4, 5, 0);
    this.camFov = 40;
    this.width = 1280;
    this.height = 720;
    this.aspect = 16 / 9;
    this.viewScale = 1;
    this.fps = 60;
    this.qualitySetting = 'auto';
    this.quality = 'alta';
    this.useBloom = true;
    this.pixelRatio = 1.5;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.setQuality(quality);
  }

  // ------------------------------------------------------------------ quality & resize
  setQuality(setting) {
    this.qualitySetting = ['auto', 'alta', 'baja'].includes(setting) ? setting : 'auto';
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const lowAuto = (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.deviceMemory && nav.deviceMemory <= 2);
    this.quality = this.qualitySetting === 'baja' || (this.qualitySetting === 'auto' && lowAuto) ? 'baja' : 'alta';
    this.useBloom = this.quality === 'alta';
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality === 'alta' ? 1.5 : 1.0);
    const size = this.quality === 'alta' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.bloomPass.strength = this.quality === 'alta' ? 0.32 : 0;
    this.resize();
  }

  setReduceShake(value) {
    this.reduceShake = Boolean(value);
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight || 720);
    this.width = w;
    this.height = h;
    this.aspect = w / h;
    this.viewScale = 1 + Math.max(0, 1.5 - this.aspect) * 0.62;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
  }

  addTrauma(amount) {
    this.trauma = clamp(this.trauma + amount, 0, 1);
  }

  // ------------------------------------------------------------------ world lifecycle
  _createAssets() {
    const gantryTex = makeGantrySignTexture();
    const hatchTex = makeHatchSignTexture();
    const brakeTex = makeBrakeSignTexture();
    const hazardTex = makeHazardStripeTexture();
    const tex = {
      diamond: makeDiamondPlateTexture(),
      carpet: makeCarpetTexture(),
      ballast: makeBallastTexture(),
      gauge: makeGaugeTexture(),
      windshield: makeWindshieldTexture(),
      hazard: hazardTex,
    };
    const mats = {
      gantrySteel: std('#3a4957', { roughness: 0.5, metalness: 0.58 }),
      hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.62, metalness: 0.18 }),
      dark: std('#17212c', { roughness: 0.6, metalness: 0.35 }),
      beacon: new THREE.MeshStandardMaterial({ color: '#ffb13b', emissive: '#ff8f1a', emissiveIntensity: 2.4, roughness: 0.4 }),
      cream: std('#f4ecd9', { roughness: 0.6 }),
      navy: std('#14315c', { roughness: 0.55, metalness: 0.22 }),
      yellow: std('#ffcf4a', { roughness: 0.5, metalness: 0.15, emissive: '#5a3a05', emissiveIntensity: 0.22 }),
      green: new THREE.MeshStandardMaterial({ color: '#57d07a', emissive: '#1d7a3c', emissiveIntensity: 1.2, roughness: 0.4 }),
      celeste: new THREE.MeshStandardMaterial({ color: '#5fbcec', emissive: '#1d6fa8', emissiveIntensity: 0.9, roughness: 0.4 }),
      warmLamp: new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffcc70', emissiveIntensity: 2.2, roughness: 0.4 }),
      gantrySign: new THREE.MeshStandardMaterial({ map: gantryTex, emissiveMap: gantryTex, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.6 }),
      hatchSign: new THREE.MeshStandardMaterial({ map: hatchTex, emissiveMap: hatchTex, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.6 }),
      brakeSign: new THREE.MeshStandardMaterial({ map: brakeTex, emissiveMap: brakeTex, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.55 }),
      strapRing: new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#b97f28', emissiveIntensity: 0.45, roughness: 0.32, metalness: 0.45 }),
      nutSteel: std('#b8c2ca', { roughness: 0.3, metalness: 0.88 }),
      nutHole: std('#1a2028', { roughness: 0.5, metalness: 0.3 }),
      birdBrown: std('#7a4d2c', { roughness: 0.82 }),
      birdDark: std('#3f2a1c', { roughness: 0.82 }),
      gauge: new THREE.MeshStandardMaterial({ map: tex.gauge, roughness: 0.5, metalness: 0.25, emissive: '#ffffff', emissiveMap: tex.gauge, emissiveIntensity: 0.16 }),
      windshield: new THREE.MeshBasicMaterial({ map: tex.windshield }),
    };
    const assets = { tex, mats, pickupAssets: createPickupAssets() };
    Object.assign(assets, createCharacterAssets(assets.pickupAssets));
    assets.mats.gauge.emissiveIntensity = 0.2;
    return assets;
  }

  _disposeWorld() {
    if (!this.world) return;
    const skip = new Set([glowTexture(), softDotTexture()]);
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    this.world.traverse((o) => {
      if (o.geometry && !geos.has(o.geometry)) geos.add(o.geometry);
      const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of list) {
        if (!m || mats.has(m)) continue;
        mats.add(m);
        for (const key of ['map', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap']) {
          const t = m[key];
          if (t && !skip.has(t) && !texs.has(t)) texs.add(t);
        }
      }
    });
    // station nameboard materials are swapped dynamically; many are not attached to a mesh at
    // disposal time, so make sure their materials and textures are released too.
    for (const m of this.runtime?.stationBoards?.mats ?? []) {
      if (!mats.has(m)) mats.add(m);
      if (m.map && !skip.has(m.map) && !texs.has(m.map)) texs.add(m.map);
      if (m.emissiveMap && !skip.has(m.emissiveMap) && !texs.has(m.emissiveMap)) texs.add(m.emissiveMap);
    }
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    this.scene.remove(this.world);
    this.world = null;
  }

  _startWorld() {
    this._disposeWorld();
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.assets = this._createAssets();
    this.runtime = {
      wheels: [],
      emissives: [],
      spinners: [],
      pickupViews: new Map(),
      pickupMap: new Map(),
      enemyViews: new Map(),
      nutPool: [],
      ghostViews: new Map(),
      strapViews: new Map(),
      cartViews: [],
      hero: null,
      heroShield: null,
      animTime: 0,
      trainSpin: 0,
      trainSpeed: 0,
      travel: 0,
      bridgeClock: 0,
      travelLayers: [],
      stationBoards: null,
      ballastTex: null,
      sea: null,
      ambient: null,
      leverArm: null,
      cabWheels: [],
      rod: null,
      cabAngle: 0,
      boltSpin: 0,
      keyRig: null,
      boltRig: null,
      birdRig: null,
      releasedRig: null,
      attractBird: null,
    };
  }

  _progressFns(stage, level) {
    const round = level.round ?? 1;
    if (stage === 'roof') {
      return {
        progressAt: (x) => globalProgressAt('roof', x, round),
        xForProgress: (p) => (p <= 0.0001 ? 4.0 : -(clamp(p, 0, 0.45) / 0.45) * ROOF_TOTAL_LEN),
        xMin: -(ROOF_TOTAL_LEN + 46),
        xMax: ROOF_START_X + 26,
        pStart: 0,
        pEnd: 0.45,
      };
    }
    if (stage === 'interior') {
      return {
        progressAt: (x) => globalProgressAt('interior', x, round),
        xForProgress: (p) => -((clamp(p, 0.45, 0.92) - 0.45) / 0.47) * INTERIOR_TOTAL_LEN,
        xMin: -(INTERIOR_TOTAL_LEN + 46),
        xMax: 26,
        pStart: 0.45,
        pEnd: 0.92,
      };
    }
    return {
      progressAt: (x) => globalProgressAt('engine', x, round),
      xForProgress: (p) => ENGINE.entryX - ((clamp(p, 0.92, 1.0) - 0.92) / 0.08) * (ENGINE.entryX - ENGINE.brakeX),
      xMin: -50,
      xMax: 26,
      pStart: 0.92,
      pEnd: 1.0,
    };
  }

  /** Builds (or rebuilds) the 3D stage for a sim level. */
  loadStage(level, stage, options = {}) {
    this.levelRef = level;
    this.stage = stage;
    this.cutscene = null;
    this._startWorld();
    const assets = this.assets;
    const rt = this.runtime;
    const fns = this._progressFns(stage, level);
    this.progressAt = fns.progressAt;
    const rng = new Rng((hashSeed(`${level.seed}:${stage}:${level.round}`) ^ 0x51ed270b) >>> 0);
    buildBackdrop(this.world, assets, { stage, ...fns, rng, runtime: rt, quality: this.quality });

    if (stage === 'roof') this._buildRoof(level, assets, rt, options);
    else if (stage === 'interior') this._buildInterior(level, assets, rt);
    else this._buildEngine(level, assets, rt);

    this._ensureHero(assets, rt);
    if (options.attract) {
      rt.hero.position.set(-28.0, ROOF_Y, 0.06);
      rt.hero.rotation.set(0, Math.PI, 0);
      poseCharacter(rt.hero, 'idle', 0, { hasBird: true });
      rt.heroShield.visible = false;
      rt.pickupMap = new Map((level.roof.pickups ?? []).map((p) => [p.id, p]));
      for (const [id, view] of rt.pickupViews) {
        const p = rt.pickupMap.get(id);
        view.group.position.y = view.baseY;
        view.group.visible = Boolean(p);
      }
    } else {
      rt.pickupMap = new Map((this.simRef?.pickups ?? []).map((p) => [p.id, p]));
    }
    // snap camera for the new stage
    const startFocus = options.attract ? -28 : this.simRef?.player.x ?? (stage === 'roof' ? 6.6 : stage === 'interior' ? 0.9 : 1.6);
    this.focusX = startFocus;
    this.camPos.set(0, 0, 0);
    this.camLook.set(0, 0, 0);
    this._firstCameraFrame = true;
  }

  _ensureHero(assets, rt) {
    if (rt.hero) return;
    rt.hero = createHero(assets);
    this.world.add(rt.hero);
    rt.heroShield = glowSprite('#7fe4ff', 2.8, 0);
    rt.heroShield.material.depthTest = true;
    this.world.add(rt.heroShield);
    if (!rt.birdRig) {
      rt.birdRig = createChimango(assets, { scale: 0.92 });
      rt.birdRig.visible = false;
      this.world.add(rt.birdRig);
      rt.releasedRig = createChimango(assets, { scale: 0.86 });
      rt.releasedRig.visible = false;
      this.world.add(rt.releasedRig);
    }
  }

  _addPickupView(p, idx) {
    const rt = this.runtime;
    const assets = this.assets;
    const view = p.kind === 'mate' ? createMate(assets, assets.pickupAssets) : createChoripan(assets, assets.pickupAssets);
    view.position.set(p.x, p.y, 0.24);
    const baseScale = p.kind === 'mate' ? 0.96 : 0.92;
    view.scale.setScalar(baseScale);
    this.world.add(view);
    rt.pickupViews.set(p.id, { group: view, kind: p.kind, baseY: p.y, baseScale, phase: idx * 0.73 });
  }

  // ------------------------------------------------------------------ stage builds
  _buildRoof(level, assets, rt, { attract = false } = {}) {
    // coaches: k=0 is the last coach (label COCHE 10)
    for (let k = 0; k < ROOF_CARS; k++) {
      const label = String(ROOF_CARS - k).padStart(2, '0');
      const textures = makeCoachSideTextures(label);
      const coach = createCoach({ carLabel: label, textures, nightEmissives: rt.emissives });
      coach.group.position.x = roofCarStart(k) - CAR_LEN / 2;
      this.world.add(coach.group);
      rt.wheels.push(...coach.wheels);
    }
    const deck = createRearDeck();
    this.world.add(deck.group);

    // locomotive at the front
    const locoNumber = String(305 + (level.round - 1));
    const loco = createLocomotive({ textures: makeLocoSideTextures(locoNumber), number: locoNumber, nightEmissives: rt.emissives });
    const locoX = -(ROOF_TOTAL_LEN + 1.0 + 9.25);
    loco.group.position.x = locoX;
    this.world.add(loco.group);
    rt.wheels.push(...loco.wheels);

    // trapdoor hatch at the front of the last coach
    this.world.add(createHatchSign(assets, level.roof.exitX - 0.35));

    // Low overpasses and their advance warning boards travel over the train on the bridge clock,
    // so the runner sees each bridge come from ahead instead of being glued to the roofs.
    const sim = this.simRef;
    const tuning = BRIDGE_TUNING.guarda;
    const fromSim = !attract && sim && Number.isFinite(sim.bridgePeriod) && sim.bridgePeriod > 0;
    const bridgeCfg = fromSim
      ? { period: sim.bridgePeriod, warnLead: sim.bridgeWarnLead, firstWorld: sim.bridgeFirstWorld }
      : {
          period: tuning.period,
          warnLead: tuning.warnLead,
          // In the attract loop the hero idles at x = -28; keep the same lead before the first bridge.
          firstWorld: (attract ? -28.0 : level.roof.startX) + tuning.firstRel,
        };
    addBridgeLayer(this.world, assets, rt, bridgeCfg);

    // pickups
    level.roof.pickups.forEach((p, i) => this._addPickupView(p, i));

    // a perch bird for the attract scene
    rt.attractBird = createChimango(assets, { scale: 0.62 });
    rt.attractBird.position.set(-26.2, ROOF_Y + 3.1, 1.2);
    if (attract) this.world.add(rt.attractBird);
    else rt.attractBird.visible = false;
  }

  _buildInterior(level, assets, rt) {
    const world = this.world;
    const floorMat = new THREE.MeshStandardMaterial({ map: assets.tex.carpet, roughness: 0.92, metalness: 0.02 });
    const underMat = std('#1b2836', { roughness: 0.62, metalness: 0.4 });
    const navy = assets.mats.navy;
    const celeste = assets.mats.celeste;
    const gold = assets.mats.yellow;
    const dark = assets.mats.dark;
    const steel = std('#8c99a5', { roughness: 0.32, metalness: 0.82 });
    const brass = std('#d9b36a', { roughness: 0.4, metalness: 0.62 });
    const wallTop = std('#152b4a', { roughness: 0.6, metalness: 0.25 });
    const lightMat = new THREE.MeshBasicMaterial({ color: '#ffe8b6' });

    // long strap rail across the whole train, including the rear section behind car 01
    const left = INTERIOR_EXIT_X - 1.2;
    const barRight = 20.0;
    const barLen = barRight - left;
    const barCx = (barRight + left) / 2;
    world.add(mesh(new THREE.BoxGeometry(barLen, 0.075, 0.075), steel, { x: barCx, y: STRAP_BAR_Y, z: 0.04, cast: false }));
    for (let sx = barRight - 0.6; sx > left; sx -= 6.2) {
      world.add(mesh(new THREE.BoxGeometry(0.045, 0.42, 0.045), steel, { x: sx, y: STRAP_BAR_Y + 0.24, z: 0.04, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(0.045, 0.42, 0.045), steel, { x: sx + 0.12, y: STRAP_BAR_Y + 0.24, z: -0.1, cast: false }));
    }
    // a light roof ridge at the back to anchor the cutaway
    world.add(mesh(new THREE.BoxGeometry(barLen + 2, 0.28, 0.34), wallTop, { x: barCx, y: 5.34, z: -1.42, cast: false }));

    // shared instanced seat data
    const clusters = [];
    const rackColors = ['#b63f3a', '#2f6b8f', '#d6a548', '#3f7a58', '#7b4a8f', '#d9c6a4'];
    const luggage = [];

    for (let k = 0; k < INTERIOR_CARS; k++) {
      const start = roofCarStart(k);
      const cx = start - CAR_LEN / 2;
      const label = String(k + 1).padStart(2, '0');
      const wallTex = makeInteriorWallTexture(label);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        emissiveMap: wallTex,
        emissive: '#ffffff',
        emissiveIntensity: 0.14,
        roughness: 0.78,
        metalness: 0.02,
      });
      rt.emissives.push({ mat: wallMat, max: 0.5, min: 0.14 });

      // floor + underframe
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.5, 0.15, 3.5), floorMat, { x: cx, y: FLOOR_Y - 0.075, z: 0.25, receive: true, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.5, 0.3, 3.56), underMat, { x: cx, y: FLOOR_Y - 0.3, z: 0.25, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.5, 0.1, 0.16), celeste, { x: cx, y: FLOOR_Y - 0.1, z: 2.02, cast: false }));

      // back wall with windows, wainscot and posters
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.24, 3.56, 0.16), [wallTop, wallTop, wallTop, wallTop, wallMat, wallTop], { x: cx, y: FLOOR_Y + 1.78, z: -1.56, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.3, 0.14, 0.34), wallTop, { x: cx, y: FLOOR_Y + 3.6, z: -1.5, cast: false }));

      // cove lighting along the top of the back wall
      world.add(mesh(new THREE.BoxGeometry(16.2, 0.07, 0.16), lightMat, { x: cx, y: FLOOR_Y + 3.44, z: -1.34, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(16.9, 0.14, 0.28), wallTop, { x: cx, y: FLOOR_Y + 3.53, z: -1.36, cast: false }));

      // luggage rack and bags
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN - 1.2, 0.07, 0.46), brass, { x: cx, y: 4.12, z: -1.22, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(CAR_LEN - 1.2, 0.045, 0.045), steel, { x: cx, y: 4.28, z: -1.44, cast: false }));
      for (let b = 0; b < 5; b++) {
        world.add(mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), steel, { x: cx - 8 + b * 4, y: 4.03, z: -1.4, cast: false }));
      }
      for (let b = 0; b < 2; b++) {
        luggage.push({ x: cx + (-4.6 + b * 7.4 + ((k * 13 + b * 7) % 5) * 0.5), y: 4.36, z: -1.22, color: rackColors[(k + b * 2) % rackColors.length], w: 1.05 + ((k + b) % 3) * 0.16, h: 0.36 + ((k + 2 * b) % 2) * 0.14 });
      }

      // seat clusters aligned with the window bays
      for (const off of [2.8, 7.4, 12.0, 16.6]) clusters.push({ cx: start - off });

      // Rear section behind car 01: the player starts at x≈0.9 and can step back to x=2.4, so the
      // cutaway must continue to the right (rear of the train) instead of ending at x≈0.12.
      if (k === 0) {
        const extCx = cx + CAR_LEN + 0.5; // 10.5: center of the rear floor section (0.25 .. 20.75)
        const extWallCx = cx + CAR_LEN + 0.24; // 10.24: back wall continues seamlessly from x=0.12
        rt.interiorRearFloorX = extCx + (CAR_LEN + 0.5) / 2;
        rt.interiorRearWallX = extWallCx + (CAR_LEN + 0.24) / 2;
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.5, 0.15, 3.5), floorMat, { x: extCx, y: FLOOR_Y - 0.075, z: 0.25, receive: true, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.5, 0.3, 3.56), underMat, { x: extCx, y: FLOOR_Y - 0.3, z: 0.25, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.5, 0.1, 0.16), celeste, { x: extCx, y: FLOOR_Y - 0.1, z: 2.02, cast: false }));
        // back wall with the same windows/poster treatment as car 01
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.24, 3.56, 0.16), [wallTop, wallTop, wallTop, wallTop, wallMat, wallTop], { x: extWallCx, y: FLOOR_Y + 1.78, z: -1.56, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN + 0.3, 0.14, 0.34), wallTop, { x: extWallCx, y: FLOOR_Y + 3.6, z: -1.5, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(16.2, 0.07, 0.16), lightMat, { x: extWallCx, y: FLOOR_Y + 3.44, z: -1.34, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(16.9, 0.14, 0.28), wallTop, { x: extWallCx, y: FLOOR_Y + 3.53, z: -1.36, cast: false }));
        // luggage rack and bags
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN - 1.2, 0.07, 0.46), brass, { x: extWallCx, y: 4.12, z: -1.22, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(CAR_LEN - 1.2, 0.045, 0.045), steel, { x: extWallCx, y: 4.28, z: -1.44, cast: false }));
        for (let b = 0; b < 5; b++) {
          world.add(mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), steel, { x: extWallCx - 8 + b * 4, y: 4.03, z: -1.4, cast: false }));
        }
        for (let b = 0; b < 2; b++) {
          luggage.push({
            x: extCx + (-4.6 + b * 7.4),
            y: 4.36,
            z: -1.22,
            color: rackColors[(b * 2 + 3) % rackColors.length],
            w: 1.05 + b * 0.16,
            h: 0.36 + b * 0.14,
          });
        }
        // seat clusters continuing the carriage behind the starting position
        for (const off of [2.8, 7.4, 12.0, 16.6]) clusters.push({ cx: off });
        // slim trim post hiding the wall seam between car 01 and its rear continuation
        world.add(mesh(new THREE.BoxGeometry(0.1, 3.5, 0.06), brass, { x: 0.12, y: FLOOR_Y + 1.78, z: -1.45, cast: false }));
        // rear end wall closing the carriage (kept beyond the camera's visible range)
        const rearEndX = extCx + CAR_LEN / 2 + 0.1;
        world.add(mesh(new THREE.BoxGeometry(0.32, 3.9, 3.6), wallTop, { x: rearEndX, y: FLOOR_Y + 1.95, z: 0.15, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(0.08, 2.2, 1.15), navy, { x: rearEndX - 0.18, y: FLOOR_Y + 1.1, z: 0.15, cast: false }));
      }

      // connector floor + portal frame between carriages
      if (k < INTERIOR_CARS - 1) {
        const bx = start - CAR_LEN - CAR_GAP / 2;
        world.add(mesh(new THREE.BoxGeometry(CAR_GAP + 0.46, 0.15, 3.3), underMat, { x: bx, y: FLOOR_Y - 0.07, z: 0.25, cast: false }));
        world.add(mesh(new THREE.BoxGeometry(0.22, 0.06, 3.4), gold, { x: bx, y: FLOOR_Y + 0.02, z: 0.25, cast: false }));
        // bellows on the back side
        world.add(mesh(new THREE.BoxGeometry(CAR_GAP + 0.3, 3.5, 0.42), wallTop, { x: bx, y: FLOOR_Y + 1.78, z: -1.56, cast: false }));
        for (let r = 0; r < 4; r++) world.add(mesh(new THREE.BoxGeometry(0.1, 3.3, 0.48), std('#243a56', { roughness: 0.7 }), { x: bx - 0.85 + r * 0.56, y: FLOOR_Y + 1.78, z: -1.56, cast: false }));
        this._addPortal(world, bx, navy, celeste, gold, dark);
      }
    }
    // portal at the front end of the cutaway (the rear now continues into the carriage section above)
    this._addPortal(world, INTERIOR_EXIT_X - 1.1, navy, celeste, gold, dark);

    // instanced seats / backs / headrests / bases / tables / pedestals
    const nSeats = clusters.length * 4;
    const cushionGeo = new THREE.BoxGeometry(0.56, 0.16, 0.48);
    const backGeo = new THREE.BoxGeometry(0.16, 0.74, 0.48);
    const headGeo = new THREE.BoxGeometry(0.19, 0.24, 0.36);
    const baseGeo = new THREE.BoxGeometry(0.48, 0.42, 1.08);
    const tableGeo = new THREE.BoxGeometry(0.52, 0.06, 0.86);
    const pedGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8);
    const cushionMat = std('#8f2f49', { roughness: 0.86 });
    const backMat = std('#7c2740', { roughness: 0.86 });
    const headMat = std('#efe1c8', { roughness: 0.8 });
    const baseMat = std('#292224', { roughness: 0.8 });
    const tableMat = std('#d8b47a', { roughness: 0.55, metalness: 0.08 });
    const pedMat = std('#38302d', { roughness: 0.65, metalness: 0.3 });
    const cushions = new THREE.InstancedMesh(cushionGeo, cushionMat, nSeats);
    const backs = new THREE.InstancedMesh(backGeo, backMat, nSeats);
    const heads = new THREE.InstancedMesh(headGeo, headMat, nSeats);
    const bases = new THREE.InstancedMesh(baseGeo, baseMat, clusters.length * 2);
    const tables = new THREE.InstancedMesh(tableGeo, tableMat, clusters.length);
    const peds = new THREE.InstancedMesh(pedGeo, pedMat, clusters.length);
    const d = new THREE.Object3D();
    let si = 0;
    let bi = 0;
    clusters.forEach((cl, ci) => {
      for (const rowSign of [-1, 1]) {
        const sx = cl.cx + rowSign * 0.66;
        const bx = cl.cx + rowSign * 0.98;
        for (const sz of [-0.78, -1.24]) {
          d.position.set(sx, FLOOR_Y + 0.43, sz);
          d.rotation.set(0, 0, 0);
          d.updateMatrix();
          cushions.setMatrixAt(si, d.matrix);
          d.position.set(bx, FLOOR_Y + 0.82, sz);
          d.updateMatrix();
          backs.setMatrixAt(si, d.matrix);
          d.position.set(bx - rowSign * 0.015, FLOOR_Y + 1.27, sz);
          d.updateMatrix();
          heads.setMatrixAt(si, d.matrix);
          si++;
        }
        d.position.set(cl.cx + rowSign * 0.66, FLOOR_Y + 0.2, -1.01);
        d.updateMatrix();
        bases.setMatrixAt(bi++, d.matrix);
      }
      d.position.set(cl.cx, FLOOR_Y + 0.75, -1.01);
      d.updateMatrix();
      tables.setMatrixAt(ci, d.matrix);
      d.position.set(cl.cx, FLOOR_Y + 0.36, -1.01);
      d.updateMatrix();
      peds.setMatrixAt(ci, d.matrix);
    });
    for (const im of [cushions, backs, heads, bases, tables, peds]) {
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = false;
      world.add(im);
    }
    // luggage on the racks
    const bagMatCache = new Map();
    for (const bag of luggage) {
      if (!bagMatCache.has(bag.color)) bagMatCache.set(bag.color, std(bag.color, { roughness: 0.72 }));
      world.add(mesh(new THREE.BoxGeometry(bag.w, bag.h, 0.36), bagMatCache.get(bag.color), { x: bag.x, y: bag.y, z: bag.z, cast: false }));
      world.add(mesh(new THREE.BoxGeometry(0.08, bag.h + 0.02, 0.4), std('#2e2824', { roughness: 0.7 }), { x: bag.x - 0.22, y: bag.y, z: bag.z, cast: false }));
    }

    // straps
    level.interior.straps.forEach((s) => {
      const v = createStrap(s, assets);
      world.add(v);
      rt.strapViews.set(s.id, v);
    });

    // carts (rolling café trolleys / luggage obstacles)
    for (const c of level.interior.carts) {
      const v = createCart(assets);
      v.position.set(c.x, FLOOR_Y, 0.08);
      world.add(v);
      rt.cartViews.push({ group: v, x: c.x });
    }

    // pickups
    level.interior.pickups.forEach((p, i) => this._addPickupView(p, i));

    // spectres
    for (const gh of level.interior.ghosts) {
      const view = createGhost(assets);
      view.position.set(gh.baseX, gh.baseY, -0.12);
      world.add(view);
      rt.ghostViews.set(gh.id, view);
    }
  }

  _addPortal(world, x, navy, celeste, gold, dark) {
    const g = new THREE.Group();
    g.position.x = x;
    // near column
    g.add(mesh(new THREE.BoxGeometry(0.22, 3.95, 0.26), navy, { y: FLOOR_Y + 1.97, z: 1.88 }));
    g.add(mesh(new THREE.BoxGeometry(0.08, 3.5, 0.1), celeste, { y: FLOOR_Y + 1.9, z: 2.02, cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.3, 0.12, 0.36), gold, { y: FLOOR_Y + 0.08, z: 1.88, cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.36, 0.7, 0.3), dark, { y: FLOOR_Y + 0.35, z: 1.86 }));
    // top beam across the cutaway
    g.add(mesh(new THREE.BoxGeometry(0.28, 0.3, 3.56), navy, { y: 5.22, z: 0.15 }));
    g.add(mesh(new THREE.BoxGeometry(0.31, 0.08, 3.6), gold, { y: 5.04, z: 0.15, cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.16, 0.62), assets_light(), { y: 4.96, z: 1.1, cast: false }));
    // far column against the wall
    g.add(mesh(new THREE.BoxGeometry(0.2, 3.7, 0.2), navy, { y: FLOOR_Y + 1.85, z: -1.47 }));
    world.add(g);
  }

  _buildEngine(level, assets, rt) {
    const world = this.world;
    const cab = createEngineCab(assets, level);
    world.add(cab.group);
    rt.leverArm = cab.leverArm;
    rt.cabWheels = cab.wheels;
    rt.rod = cab.rod;
    rt.brakeRest = -0.34;
    rt.brakeTarget = -0.34;

    rt.keyRig = createKey(assets);
    rt.keyRig.position.set(level.engine.key.x, level.engine.key.y, 0.25);
    world.add(rt.keyRig);

    rt.boltRig = createBolt(assets);
    rt.boltRig.position.set(level.engine.bolt.maxX, FLOOR_Y + 2.0, 0.25);
    world.add(rt.boltRig);
  }

  // ------------------------------------------------------------------ attract mode
  showAttract(seed = 305, difficulty = 'guarda') {
    this.mode = 'attract';
    this.cutscene = null;
    this.simRef = null;
    const level = generateLevel({ seed, difficulty, round: 1 });
    this.attractLevel = level;
    this.loadStage(level, 'roof', { attract: true });
    this.runtime.hero.scale.setScalar(CHAR_SCALE * 1.18);
    this.envProgress = 0.045;
    this.focusX = -28.0;
  }

  syncAttract(dt) {
    if (this.mode !== 'attract' || !this.runtime.hero) return;
    const step = Math.min(0.1, Math.max(0.0001, dt));
    this.time += step;
    this.shakeTime += step;
    const rt = this.runtime;
    const t = this.time;
    rt.animTime += step;
    rt.trainSpeed = TRAVEL_SPEED.attract;
    rt.travel += step * rt.trainSpeed;
    rt.bridgeClock = rt.travel;
    rt.trainSpin -= step * rt.trainSpeed;
    for (const w of rt.wheels) w.rotation.z = rt.trainSpin;
    const heroX = -28.0;
    const camX = heroX - 0.2 + Math.sin(t * 0.075) * 1.6;
    const hero = rt.hero;
    hero.position.set(heroX, ROOF_Y, 0.06);
    hero.rotation.set(0, Math.PI, 0);
    poseCharacter(hero, 'idle', rt.animTime, { hasBird: true });
    if (hero.userData.shoulderBird) hero.userData.shoulderBird.visible = true;
    rt.heroShield.visible = false;
    if (rt.attractBird) {
      const bx = -26.2 + Math.sin(t * 0.22) * 1.8;
      const by = ROOF_Y + 3.1 + Math.sin(t * 0.7) * 0.3;
      rt.attractBird.position.set(bx, by, 1.3);
      rt.attractBird.rotation.y = 0;
      poseChimango(rt.attractBird, t * 6.4, { glide: 0.2 });
    }
    this.focusX = heroX - 2.65 + Math.sin(t * 0.075) * 1.3;
    // floating pickups near the hero in the attract scene (far ones stay hidden to save draw calls)
    for (const [id, view] of rt.pickupViews) {
      const p = rt.pickupMap.get(id);
      const near = p && Math.abs(p.x - heroX) < 21;
      view.group.visible = Boolean(near);
      if (!near) continue;
      view.group.position.y = view.baseY + Math.sin(t * 2.4 + view.phase) * 0.12;
      view.group.rotation.y = Math.sin(t * 1.3 + view.phase) * 0.45;
      const s = view.baseScale * (1 + 0.05 * Math.sin(t * 3.1 + view.phase));
      view.group.scale.setScalar(s);
    }
    this._updateWorldAnimations(step, { attract: true });
    this._updateEnvironment(0.045 + 0.012 * Math.sin(t * 0.05), this.focusX, step);

    // simple, cinematic menu camera: hero on the right third of the frame, with sky and sun above.
    // Only a slow, gentle breathing drift: the motion in the shot comes from the passing landscape.
    const pos = _v1.set(camX, 7.4 + Math.sin(t * 0.11) * 0.1, 13.0 * this.viewScale);
    const look = _v2.set(this.focusX, 5.1 + Math.sin(t * 0.09) * 0.05, 0);
    this.camPos.copy(pos);
    this.camLook.copy(look);
    this.camFov = 42;
    this._applyCamera(pos, look, 42, step);
  }

  // ------------------------------------------------------------------ play sync
  sync(sim, dt) {
    if (!sim) return;
    const step = Math.min(0.1, Math.max(0.0001, dt));
    this.time += step;
    this.shakeTime += step;
    this.simRef = sim;
    if (this.mode !== 'play' || this.levelRef !== sim.level || this.stage !== sim.stage) {
      this.mode = 'play';
      this.loadStage(sim.level, sim.stage);
    }
    const rt = this.runtime;
    const p = sim.player;
    rt.animTime += step;
    rt.bridgeClock = sim.bridgeClock || 0;
    rt.pickupMap = new Map(sim.pickups.map((pu) => [pu.id, pu]));

    // cutscene bookkeeping
    if (sim.status === 'transition' && (!this.cutscene || this.cutscene.type !== 'dive')) {
      this.cutscene = { type: 'dive', t: 0, duration: sim.transition?.duration ?? 1.15 };
    }
    if (sim.status === 'won' && (!this.cutscene || this.cutscene.type !== 'victory')) {
      this.cutscene = {
        type: 'victory',
        t: 0,
        startPos: this.camPos.clone(),
        startLook: this.camLook.clone(),
        startFov: this.camFov,
        playerX: p.x,
      };
    } else if (sim.status === 'gameover' && (!this.cutscene || this.cutscene.type !== 'gameover')) {
      this.cutscene = { type: 'gameover', t: 0 };
    }
    if (this.cutscene) this.cutscene.t += step;

    // focus follows the runner, with a small lean into the direction of travel
    const focusTarget = p.x + clamp(p.vx, -MOVE_SPEED, MOVE_SPEED) * 0.045;
    this.focusX = this._firstCameraFrame ? focusTarget : damp(this.focusX, focusTarget, 7.5, step);

    // ---------------------------------------------------------- hero
    const hero = rt.hero;
    const hangOffset = p.hanging ? 0.17 : 0;
    hero.position.set(p.x, p.y + hangOffset, 0.06);
    const faceRot = p.facing === 1 ? 0 : Math.PI;
    let heroMode = 'idle';
    if (sim.status === 'won') heroMode = 'cheer';
    else if (p.kickTimer > 0.02) heroMode = p.hanging ? 'hangKick' : 'kick';
    else if (p.hanging) heroMode = 'hang';
    else if (!p.grounded) heroMode = p.vy > 1.2 ? 'jump' : 'fall';
    else if (p.ducking) heroMode = 'duck';
    else if (Math.abs(p.vx) > 0.7) heroMode = 'run';
    hero.rotation.set(0, faceRot, 0);
    const wasDuck = hero.userData.wasDuck;
    poseCharacter(hero, heroMode, rt.animTime, { hasBird: sim.hasBird, rate: 11 + Math.abs(p.vx) * 0.6 });
    // smooth duck transition by blending body height quickly
    if (wasDuck !== undefined) {
      const targetY = heroMode === 'duck' ? 0.1 : 0.55;
      hero.userData.body.position.y = lerp(hero.userData.body.position.y, targetY, 0.35);
    }
    hero.userData.wasDuck = heroMode === 'duck';
    // invulnerability aura
    const shield = rt.heroShield;
    if (p.invuln > 0 && sim.status === 'playing') {
      shield.visible = true;
      shield.position.set(p.x, p.y + (p.ducking ? 0.5 : 0.85), 0.25);
      shield.material.opacity = 0.22 + 0.12 * Math.sin(this.time * 14);
      const s = p.ducking ? 2.0 : 2.6;
      shield.scale.setScalar(s);
    } else {
      shield.visible = false;
    }
    const blinkHero = sim.status === 'gameover';
    hero.visible = !blinkHero || Math.floor(this.time * 8) % 2 === 0;

    // ---------------------------------------------------------- enemies
    this._syncEnemies(sim, step);
    // ---------------------------------------------------------- projectiles
    this._syncProjectiles(sim, step);
    // ---------------------------------------------------------- birds
    this._syncBirds(sim, step);
    // ---------------------------------------------------------- ghosts & straps
    this._syncGhosts(sim, step);
    this._syncStraps(sim);
    this._syncCarts(sim);
    // ---------------------------------------------------------- pickups & engine objects
    this._syncPickups(sim, step);
    this._syncEngine(sim, step);
    // ---------------------------------------------------------- world animation + env
    this._updateWorldAnimations(step, { sim });
    const progress = sim.stage === 'roof' ? globalProgressAt('roof', p.x, sim.round) : sim.stage === 'interior' ? globalProgressAt('interior', p.x, sim.round) : globalProgressAt('engine', p.x, sim.round);
    this.envProgress = progress;
    this._updateEnvironment(progress, this.focusX, step);

    // ---------------------------------------------------------- camera
    this._updatePlayCamera(sim, step);

    // train speed: the landscape streams past at this speed; the brakes bring it to rest at victory
    const targetSpeed = trainSpeedFor(sim.status);
    rt.trainSpeed = damp(rt.trainSpeed, targetSpeed, targetSpeed === 0 ? 0.9 : 3, step);
    rt.travel += step * rt.trainSpeed;
    rt.trainSpin -= step * rt.trainSpeed;
    for (const w of rt.wheels) w.rotation.z = rt.trainSpin;
  }

  _syncEnemies(sim, step) {
    const rt = this.runtime;
    const assets = this.assets;
    const seen = new Set();
    for (const e of sim.enemies) {
      if (!e.active) continue;
      seen.add(e.id);
      let rig = rt.enemyViews.get(e.id);
      if (!rig) {
        rig = createRojo(assets);
        rig.userData.phase = ((hashSeed(String(e.id)) % 100) / 100) * 3;
        rig.userData.throwFlash = 0;
        this.world.add(rig);
        rt.enemyViews.set(e.id, rig);
      }
      rig.userData.throwFlash = Math.max(0, (rig.userData.throwFlash || 0) - step);
      rig.visible = true;
      rig.position.set(e.x, e.y, 0.06);
      let face = e.facing >= 0 ? 1 : -1;
      if (e.state === 'flying') {
        rig.rotation.set(0, face === 1 ? 0 : Math.PI, e.spin);
        poseCharacter(rig, 'flying', rt.animTime + rig.userData.phase, {});
        continue;
      }
      rig.rotation.z = 0;
      rig.rotation.y = face === 1 ? 0 : Math.PI;
      let mode = 'idle';
      if (e.state === 'windup') mode = 'windup';
      else if (rig.userData.throwFlash > 0) mode = 'throw';
      else if (e.kind === 'walker' || e.kind === 'interiorChaser') mode = 'run';
      else if (e.kind === 'roofChaser') mode = e.grounded ? 'run' : 'jump';
      poseCharacter(rig, mode, rt.animTime + rig.userData.phase, { rate: 14 + (e.kind === 'roofChaser' ? 2 : 0) });
    }
    for (const [id, rig] of rt.enemyViews) {
      if (!seen.has(id)) {
        this.world.remove(rig);
        rt.enemyViews.delete(id);
      }
    }
  }

  onSimEvent(ev) {
    if (ev.type === 'throw') {
      const rig = this.runtime?.enemyViews?.get(ev.id);
      if (rig) rig.userData.throwFlash = 0.24;
    }
  }

  _syncProjectiles(sim, step) {
    const rt = this.runtime;
    const assets = this.assets;
    while (rt.nutPool.length < sim.projectiles.length) {
      const n = createNut(assets);
      n.visible = false;
      this.world.add(n);
      rt.nutPool.push({ group: n, spin: 0 });
    }
    for (let i = 0; i < rt.nutPool.length; i++) {
      const slot = rt.nutPool[i];
      const q = sim.projectiles[i];
      if (!q) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.group.position.set(q.x, q.y, 0.32);
      slot.spin += step * (q.vx >= 0 ? -15 : 15);
      slot.group.rotation.z = slot.spin;
      const pulse = 1 + 0.08 * Math.sin(this.time * 22 + i);
      slot.group.scale.setScalar(pulse);
      slot.group.userData.glow.material.opacity = q.kind === 'high' ? 0.55 : 0.4;
      slot.group.userData.glow.material.color.set(q.kind === 'high' ? '#ff6a44' : '#ffb03c');
    }
  }

  _syncBirds(sim, step) {
    const rt = this.runtime;
    const t = this.time;
    if (rt.birdRig) {
      const b = sim.bird;
      rt.birdRig.visible = Boolean(b && b.active);
      if (b && b.active) {
        rt.birdRig.position.set(b.x, b.y, 0.35);
        rt.birdRig.rotation.set(0, 0, Math.sin(t * 3.1) * 0.08);
        poseChimango(rt.birdRig, t * 17, {});
      }
    }
    if (rt.releasedRig) {
      const b = sim.releasedBird;
      rt.releasedRig.visible = Boolean(b);
      if (b) {
        rt.releasedRig.position.set(b.x, b.y, 0.36);
        rt.releasedRig.rotation.set(0, b.vx >= 0 ? 0 : Math.PI, Math.sin(t * 8) * 0.05);
        poseChimango(rt.releasedRig, t * 28, {});
      }
    }
  }

  _syncGhosts(sim, step) {
    const rt = this.runtime;
    if (sim.stage !== 'interior') return;
    const px = sim.player.x;
    for (const gh of sim.ghosts) {
      const view = rt.ghostViews.get(gh.id);
      if (!view) continue;
      const near = Math.abs(gh.x - px) < 24;
      view.visible = near;
      if (!near) continue;
      view.position.set(gh.x, gh.y, -0.12);
      const pulse = 1 + 0.05 * Math.sin(this.time * 5 + gh.phase);
      view.scale.set(0.95 * pulse, 0.95 * (2 - pulse), 0.95);
      view.rotation.z = Math.sin(this.time * 2.4 + gh.phase) * 0.07;
      view.userData.shell.rotation.y = this.time * 1.2 + gh.phase;
      view.userData.glow.material.opacity = 0.48 + 0.15 * Math.sin(this.time * 6 + gh.phase);
    }
  }

  _syncStraps(sim) {
    const rt = this.runtime;
    const p = sim.player;
    let nearest = null;
    let best = 9;
    if (sim.stage === 'interior' && !p.hanging) {
      const hasEnemy = typeof sim._enemyInKickRange === 'function' ? sim._enemyInKickRange() : false;
      if (!hasEnemy) {
        for (const s of sim.straps) {
          const d = Math.abs(s.x - p.x);
          if (d < best && d <= 0.95) {
            best = d;
            nearest = s.id;
          }
        }
      }
    }
    for (const [id, view] of rt.strapViews) {
      const near = Math.abs(view.position.x - p.x) < 23;
      view.visible = near;
      if (!near) continue;
      const mat = view.userData.ringMat;
      const active = id === p.strapId;
      const highlight = id === nearest;
      const target = active ? 1.5 : highlight ? 0.95 + 0.35 * Math.sin(this.time * 7) : 0.42;
      mat.emissiveIntensity = damp(mat.emissiveIntensity, target, 10, 0.016);
      // straps sway with the swaying carriage; the one you hang from swings more
      const speedFactor = clamp((this.runtime.trainSpeed || 0) / TRAVEL_SPEED.playing, 0, 1.3);
      const sway =
        Math.sin(this.time * 4.4 + view.position.x * 0.9) * 0.055 * speedFactor +
        Math.sin(this.time * 8.1 + view.position.x) * 0.02 * speedFactor;
      view.userData.ring.rotation.z = active ? Math.sin(this.time * 4.8) * 0.18 : sway;
    }
  }

  _syncCarts(sim) {
    if (sim.stage !== 'interior') return;
    const px = sim.player.x;
    for (const cv of this.runtime.cartViews) cv.group.visible = Math.abs(cv.x - px) < 24;
  }

  _syncPickups(sim, step) {
    const rt = this.runtime;
    const t = this.time;
    const px = sim.player.x;
    for (const [id, view] of rt.pickupViews) {
      const p = rt.pickupMap.get(id);
      if (!p) {
        view.group.visible = false;
        continue;
      }
      const near = Math.abs(p.x - px) < 22;
      view.group.visible = !p.collected && near;
      if (p.collected || !near) continue;
      view.group.position.y = view.baseY + Math.sin(t * 2.4 + view.phase) * 0.12;
      view.group.rotation.y = Math.sin(t * 1.3 + view.phase) * 0.45;
      const s = view.baseScale * (1 + 0.05 * Math.sin(t * 3.1 + view.phase));
      view.group.scale.setScalar(s);
      if (view.group.userData.glow) view.group.userData.glow.material.opacity = 0.42 + 0.18 * Math.sin(t * 4.2 + view.phase);
    }
    if (sim.stage === 'engine' && rt.keyRig) {
      const k = sim.key;
      rt.keyRig.visible = Boolean(k && !k.collected);
      if (k && !k.collected) {
        rt.keyRig.position.set(k.x, k.y + Math.sin(t * 2.6) * 0.12, 0.32);
        rt.keyRig.rotation.y = t * 1.7;
      }
    }
  }

  _syncEngine(sim, step) {
    const rt = this.runtime;
    if (sim.stage !== 'engine') return;
    // brake lever
    if (rt.leverArm) {
      const target = sim.brake?.pulled ? 0.72 : -0.34;
      rt.leverArm.rotation.z = damp(rt.leverArm.rotation.z, target, 7.5, step);
    }
    // giant wheels & coupling rod: angular speed matches the track scrolling (v / radius)
    const playing = sim.status === 'playing' || sim.status === 'transition';
    const cruise = rt.trainSpeed > 0.5 ? rt.trainSpeed : TRAVEL_SPEED.playing;
    const targetSpeed = playing ? (cruise / 1.08) * 0.92 : sim.status === 'won' ? 0 : 2.2;
    rt.cabSpeed = damp(rt.cabSpeed ?? targetSpeed, targetSpeed, sim.status === 'won' ? 0.75 : 4, step);
    rt.cabAngle = (rt.cabAngle ?? 0) + step * rt.cabSpeed;
    for (const w of rt.cabWheels) w.rotation.z = rt.cabAngle;
    if (rt.rod) {
      rt.rod.position.x = -9.2 + 0.34 * Math.cos(rt.cabAngle);
      rt.rod.position.y = 0.52 + 0.34 * Math.sin(rt.cabAngle);
    }
    // bouncing screw
    if (rt.boltRig && sim.bolt) {
      rt.boltRig.position.set(sim.bolt.x, sim.bolt.y, 0.26);
      rt.boltSpin += step * (sim.status === 'won' ? 1.6 : 9.5);
      rt.boltRig.rotation.z = rt.boltSpin;
    }
  }

  _updateWorldAnimations(step, { sim = null, attract = false } = {}) {
    const rt = this.runtime;
    const t = this.time;
    for (const sp of rt.spinners) sp.object.rotation.z = (sp.object.rotation.z + step * sp.speed) % (Math.PI * 2);
    if (rt.ambient) {
      rt.ambient.points.position.y = Math.sin(t * 0.33) * 0.18;
      rt.ambient.points.position.x = Math.sin(t * 0.12) * 0.9;
    }
    // beacons breathe
    if (this.assets?.mats?.beacon) {
      this.assets.mats.beacon.emissiveIntensity = 1.9 + Math.sin(t * 5.5) * 0.9;
    }
    void sim;
    void attract;
  }

  // ------------------------------------------------------------------ environment & lights
  _updateEnvironment(progress, focusX, step) {
    const env = sampleEnvironment(progress);
    const u = this.skyUniforms;
    u.uTop.value.copy(env.top);
    u.uHorizon.value.copy(env.horizon);
    u.uBottom.value.copy(env.bottom);
    u.uSunColor.value.copy(env.sun);
    u.uCloudColor.value.copy(env.cloudColor);
    u.uSunDir.value.copy(env.sunDir);
    u.uSunSize.value = env.sunSize;
    u.uStars.value = env.stars;
    u.uClouds.value = env.clouds;
    u.uTime.value = this.time;

    this.scene.fog.color.copy(env.fog);
    this.scene.fog.near = 46;
    this.scene.fog.far = lerp(190, 155, env.night);

    this.hemi.color.copy(env.hemiSky);
    this.hemi.groundColor.copy(env.hemiGround);
    this.hemi.intensity = env.hemiIntensity * 0.5;
    this.sun.color.copy(env.sun);
    this.sun.intensity = env.sunIntensity * 0.63;
    // keep the shadow frustum near the action
    const tx = focusX - 1.0;
    this.sun.target.position.set(tx, 2.4, 0);
    const sx = clamp(env.sunDir.x, -0.75, 0.75);
    this.sun.position.set(tx + sx * 20, 18, 14);
    this.fill.color.copy(env.hemiSky);
    this.fill.intensity = lerp(0.1, 0.06, env.night);
    this.scene.environmentIntensity = env.envIntensity * 0.85;
    this.renderer.toneMappingExposure = env.exposure;

    for (const e of this.runtime.emissives ?? []) {
      e.mat.emissiveIntensity = e.min + (e.max - e.min) * env.night;
    }

    // interior / cab fill lights
    if (this.mode === 'play' && this.stage === 'interior') {
      this.pointA.visible = this.pointB.visible = true;
      this.pointA.color.set('#ffd9aa');
      this.pointB.color.set('#ffc28c');
      this.pointA.intensity = lerp(28, 46, env.night);
      this.pointB.intensity = lerp(16, 28, env.night);
      this.pointA.position.set(focusX + 3.4, 4.6, 4.2);
      this.pointB.position.set(focusX - 6.5, 4.1, 2.2);
    } else if (this.mode === 'play' && this.stage === 'engine') {
      this.pointA.visible = this.pointB.visible = true;
      this.pointA.color.set('#ffc68a');
      this.pointB.color.set('#ff8a52');
      const flick = 1 + 0.05 * Math.sin(this.time * 11);
      this.pointA.intensity = 30 * flick;
      this.pointB.intensity = 18;
      this.pointA.position.set(focusX + 2.6, 4.5, 4.2);
      this.pointB.position.set(focusX - 7.0, 3.7, 2.6);
    } else {
      this.pointA.visible = this.pointB.visible = false;
      this.pointA.intensity = 0;
      this.pointB.intensity = 0;
    }

    if (this.assets?.mats?.windshield) {
      this.assets.mats.windshield.color.setScalar(1);
    }
    void step;
  }

  // ------------------------------------------------------------------ cameras
  _applyCamera(pos, look, fov, step) {
    this.camPos.copy(pos);
    this.camLook.copy(look);
    this.camFov = fov;
    this.camera.position.copy(pos);
    this.camera.lookAt(look);

    // trauma-based shake (real time), respecting the accessibility setting
    this.trauma = Math.max(0, this.trauma - 1.15 * step);
    const shakeAmt = this.trauma * this.trauma * (this.reduceShake ? 0.22 : 1);
    if (shakeAmt > 0.0005) {
      const st = this.shakeTime * 32;
      this.camera.position.x += Math.sin(st * 1.7) * 0.22 * shakeAmt;
      this.camera.position.y += Math.sin(st * 2.3 + 1.1) * 0.2 * shakeAmt;
      this.camera.position.z += Math.sin(st * 1.3 + 0.4) * 0.12 * shakeAmt;
      this.camera.rotateZ(Math.sin(st * 1.9 + 0.7) * 0.014 * shakeAmt);
    }
    if (Math.abs(this.camera.fov - fov) > 0.001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  _updatePlayCamera(sim, step) {
    const p = sim.player;
    const cs = this.cutscene;
    const vs = this.viewScale;
    let pos = _v1;
    let look = _v2;
    let fov = 40;
    let lambda = 7.5;

    if (cs?.type === 'victory') {
      const k = easeOutCubic(clamp(cs.t / 2.4, 0, 1));
      const driftX = Math.sin(cs.t * 0.32) * 0.5;
      const driftY = Math.sin(cs.t * 0.45) * 0.2;
      // swing around to the front-left of the locomotive: show its nose, headlights and
      // number board, with the Mar del Plata sign and skyline behind.
      const px = cs.playerX ?? p.x;
      _tmpPos.set(px - 16.4 + driftX, 8.9 + driftY, 14.8 * vs);
      _tmpLook.set(px - 4.1, 4.15, -2.3);
      if (cs.startPos) {
        this.camPos.lerpVectors(cs.startPos, _tmpPos, k);
        this.camLook.lerpVectors(cs.startLook, _tmpLook, k);
        this.camFov = lerp(cs.startFov, 42, k);
      } else {
        this.camPos.lerp(_tmpPos, 1 - Math.exp(-2.4 * step));
        this.camLook.lerp(_tmpLook, 1 - Math.exp(-2.4 * step));
        this.camFov = damp(this.camFov, 42, 3, step);
      }
      this._applyCamera(this.camPos, this.camLook, this.camFov, step);
      return;
    }
    if (cs?.type === 'gameover') {
      if (this._firstCameraFrame) this._firstCameraFrame = false;
      const targetPos = _tmpPos.set(p.x + 0.4, 4.6, 10.2 * vs);
      const targetLook = _tmpLook.set(p.x, Math.max(p.y + 0.75, sim.stage === 'roof' ? ROOF_Y + 0.6 : FLOOR_Y + 0.7), 0);
      this.camPos.lerp(targetPos, 1 - Math.exp(-2.2 * step));
      this.camLook.lerp(targetLook, 1 - Math.exp(-3.0 * step));
      this.camFov = damp(this.camFov, 41, 3, step);
      this._applyCamera(this.camPos, this.camLook, this.camFov, step);
      return;
    }
    const stage = sim.stage;
    let ox;
    let oy;
    let oz;
    let lx;
    let ly;
    fov = 40;
    if (stage === 'roof') {
      ox = 0.15;
      oy = 7.5;
      oz = 12.6;
      lx = -1.35;
      ly = 5.22;
    } else if (stage === 'interior') {
      ox = 0.15;
      oy = 5.65;
      oz = 11.5;
      lx = -1.25;
      ly = 3.55;
    } else {
      ox = 0.35;
      oy = 5.0;
      oz = 12.4;
      lx = -1.15;
      ly = 3.55;
    }
    pos.set(this.focusX + ox, oy, oz * vs);
    look.set(this.focusX + lx, ly, 0);

    if (cs?.type === 'dive') {
      const dur = cs.duration || 1.15;
      const k = easeInOut(clamp(cs.t / dur, 0, 1));
      // rush toward the trapdoor / cab door, then dip under the roofline
      pos.x -= k * 1.7;
      pos.y -= k * (stage === 'roof' ? 2.1 : 1.25);
      pos.z = lerp(pos.z, pos.z * 0.8, k);
      look.x -= k * 0.9;
      look.y -= k * (stage === 'roof' ? 0.55 : 0.35);
      fov = 40 + k * 5.5;
      lambda = 6.5;
    }

    if (this._firstCameraFrame) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      this.camFov = fov;
      this._firstCameraFrame = false;
      this._applyCamera(pos, look, fov, step);
      return;
    }
    this.camPos.lerp(pos, 1 - Math.exp(-lambda * step));
    this.camLook.lerp(look, 1 - Math.exp(-lambda * 1.3 * step));
    this.camFov = damp(this.camFov, fov, 5, step);
    // The camera stays steady (no continuous rail rumble or vertical bob): all sense of speed
    // comes from the streaming landscape, wheels and particles, not from shaking the viewport.
    this._applyCamera(this.camPos, this.camLook, this.camFov, step);
  }

  // ------------------------------------------------------------------ render & helpers
  /** Wrap periodic scenery layers around the camera and scroll track/sea textures. */
  _updateTravelLayers() {
    const rt = this.runtime;
    if (!rt) return;
    const camX = this.camera.position.x;
    const travel = rt.travel || 0;
    for (const layer of rt.travelLayers ?? []) {
      const clock = layer.clock === 'bridge' ? rt.bridgeClock || 0 : travel;
      layer.group.position.x = layerOrigin(camX, clock, layer.period, layer.halfSpan);
    }
    if (rt.ballastTex) rt.ballastTex.offset.x = -wrap(travel / 4.2, 1);
    if (rt.sea?.mat?.map) rt.sea.mat.map.offset.x = wrap(this.time * 0.008, 1);
    updateStationBoards(rt, this.envProgress ?? 0);
  }

  render() {
    this.sky.position.x = this.camera.position.x;
    this.sky.position.y = 0;
    this._updateTravelLayers();
    if (this.useBloom) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** CSS-pixel projection of a world point. */
  project(x, y, z) {
    _proj.set(x, y, z).project(this.camera);
    const behind = _proj.z > 1;
    return {
      x: (_proj.x * 0.5 + 0.5) * this.width,
      y: (-_proj.y * 0.5 + 0.5) * this.height,
      visible: !behind && _proj.x > -1.2 && _proj.x < 1.2 && _proj.y > -1.3 && _proj.y < 1.3,
    };
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this._disposeWorld();
    this.composer.dispose?.();
    this.envTex?.dispose?.();
    this.renderer.dispose();
  }
}

// helpers that need a material instance not stored on assets
function assets_light() {
  return new THREE.MeshBasicMaterial({ color: '#ffe7b2' });
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpLook = new THREE.Vector3();
const _proj = new THREE.Vector3();
