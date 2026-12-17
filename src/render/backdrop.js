// Pampa-to-coast scenery: infinitely streaming track, fields, trees, estancias, stations and the
// Mar del Plata skyline. Scenic layers wrap around the camera while the train stays in its own frame.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { STATIONS, GANTRY_HALF_W, GANTRY_BOTTOM } from '../game/constants.js';
import { stationAt } from '../game/scoring.js';
import { Rng } from '../game/rng.js';
import { copiesForLayer, wrap } from './travel.js';
import {
  makeCanvas,
  canvasTexture,
  makeStationSignTexture,
  makeCityBuildingTextures,
  makeCitySignTexture,
  makeFieldRowTexture,
  makeBridgeWarningTexture,
  glowTexture,
  softDotTexture,
  makePosterTexture,
} from './textures.js';
import { std, mesh, boxMesh, glowSprite, createGantry } from './models.js';

const C = (hex) => new THREE.Color(hex);

const FIELD_PALETTE = [
  { max: 0.34, near: ['#6f9e40', '#81ac47', '#5d8d3c', '#c8a246', '#9caa4d'], mid: ['#88a34d', '#b09d51', '#749343', '#939e52'], far: ['#718f5c', '#849a67', '#999e64'] },
  { max: 0.56, near: ['#5f8246', '#6c8a45', '#8a8149', '#7a8c48'], mid: ['#6f844c', '#8a7e50', '#5c754b', '#7d8358'], far: ['#607063', '#797368', '#556368'] },
  { max: 0.8, near: ['#2e4c4f', '#375551', '#3e4a4c', '#344a50'], mid: ['#2e4556', '#374d5c', '#2a3e50'], far: ['#293a54', '#35455e', '#25324c'] },
  { max: 1.01, near: ['#294653', '#3c4a52', '#5e594d', '#344a54'], mid: ['#233c55', '#2f465f', '#1f334b'], far: ['#1c2e4a', '#263958', '#182742'] },
];

function fieldPalette(p) {
  return FIELD_PALETTE.find((z) => p < z.max) ?? FIELD_PALETTE[FIELD_PALETTE.length - 1];
}

function treeColors(p, rng) {
  if (p < 0.34) return rng.pick(['#3d6a32', '#4c7a38', '#365e2e', '#587f38']);
  if (p < 0.56) return rng.pick(['#3e5e45', '#4f674a', '#37523f']);
  if (p < 0.8) return rng.pick(['#243d44', '#2c484e', '#1f343e']);
  return rng.pick(['#1b2d3b', '#223846', '#182735']);
}

function makeSeaTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#31528a');
  g.addColorStop(0.28, '#1c3c70');
  g.addColorStop(1, '#081a36');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // horizon glow
  const hg = ctx.createLinearGradient(0, 48, 0, 110);
  hg.addColorStop(0, 'rgba(140,170,240,0)');
  hg.addColorStop(0.4, 'rgba(160,180,245,0.35)');
  hg.addColorStop(1, 'rgba(100,140,220,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 48, 512, 70);
  // wave glints
  let s = 9182;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 90; i++) {
    const y = 62 + rnd() * 180;
    const w = 12 + rnd() * (30 + (y - 60) * 0.4);
    ctx.fillStyle = `rgba(170,210,255,${0.12 + rnd() * 0.28})`;
    ctx.fillRect(rnd() * 512, y, w, 1.5 + rnd() * 2);
  }
  // moon path
  for (let i = 0; i < 22; i++) {
    ctx.fillStyle = `rgba(255,238,190,${0.42 - i * 0.017})`;
    const w = 14 + i * 2.6;
    ctx.fillRect(350 - w / 2 + Math.sin(i * 1.7) * 6, 64 + i * 8, w, 3);
  }
  return canvasTexture(canvas);
}

function makeEstancia(assets, rng, nightEmissives) {
  const group = new THREE.Group();
  const wallMat = std(rng.pick(['#eadfc8', '#e5d6bb', '#f0e7d6']), { roughness: 0.82 });
  const roofMat = std(rng.pick(['#b34a35', '#9c3f30', '#c0613b']), { roughness: 0.8 });
  const trim = std('#f7f2e6', { roughness: 0.7 });
  const wood = std('#5a3f2a', { roughness: 0.85 });
  const siloMat = std('#d5d1c6', { roughness: 0.55, metalness: 0.35 });

  // house
  group.add(boxMesh(4.2, 2.0, 2.6, wallMat, { y: 1.0 }));
  const roofA = boxMesh(4.7, 0.14, 1.75, roofMat, { y: 2.28, z: 0.65, rx: 0.55 });
  const roofB = boxMesh(4.7, 0.14, 1.75, roofMat, { y: 2.28, z: -0.65, rx: -0.55 });
  group.add(roofA, roofB);
  // porch posts
  for (const x of [-1.8, -0.6, 0.6, 1.8]) group.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.0, 6), trim, { x, y: 1.0, z: 1.5, cast: false }));
  group.add(boxMesh(4.4, 0.12, 1.15, roofMat, { y: 2.12, z: 1.5, rx: 0.12 }));
  // door & windows (emissive panes)
  const winMat = new THREE.MeshStandardMaterial({ color: '#ffd98e', emissive: '#ffbf5e', emissiveIntensity: 0.1, roughness: 0.4 });
  nightEmissives.push({ mat: winMat, max: 2.2, min: 0.2 });
  group.add(boxMesh(0.7, 1.25, 0.1, wood, { x: 0, y: 0.68, z: 1.33, cast: false }));
  for (const x of [-1.35, 1.35]) {
    group.add(boxMesh(0.62, 0.74, 0.08, winMat, { x, y: 1.25, z: 1.33, cast: false }));
    group.add(boxMesh(0.74, 0.09, 0.12, wood, { x, y: 0.85, z: 1.35, cast: false }));
  }
  // water tank
  const tank = new THREE.Group();
  tank.position.set(3.6, 0, -0.4);
  for (const [dx, dz] of [
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.45, 0.45],
    [0.45, 0.45],
  ]) tank.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.6, 6), wood, { x: dx, y: 1.3, z: dz, cast: false }));
  tank.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.0, 14), wood, { y: 3.0 }));
  tank.add(mesh(new THREE.ConeGeometry(0.9, 0.6, 14), std('#6b4a34', { roughness: 0.8 }), { y: 3.8 }));
  group.add(tank);
  // silos
  const nSilos = rng.int(2, 3);
  for (let i = 0; i < nSilos; i++) {
    const sx = -3.2 - i * 1.4;
    const h = rng.range(2.6, 3.8);
    group.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, h, 14), siloMat, { x: sx, y: h / 2, z: -0.4 }));
    group.add(mesh(new THREE.SphereGeometry(0.63, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#b9c2c8', { roughness: 0.45, metalness: 0.45 }), { x: sx, y: h, z: -0.4, sy: 0.5 }));
    for (let k = 1; k <= 2; k++) group.add(mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.06, 14), std('#8f9ba3', { roughness: 0.5, metalness: 0.4 }), { x: sx, y: (h * k) / 3, z: -0.4, cast: false }));
  }
  // little flag pole
  group.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 6), trim, { x: 2.7, y: 1.7, z: 1.2, cast: false }));
  const flagMat = std('#6ec5ff', { roughness: 0.7, side: THREE.DoubleSide });
  group.add(boxMesh(0.04, 0.36, 0.8, mFlag(flagMat), { x: 2.7, y: 3.1, z: 1.6, cast: false }));
  return group;
}

function mFlag(mat) {
  return mat;
}

function makeWindmill(assets, rng, runtime) {
  const group = new THREE.Group();
  const lattice = std('#7a6b58', { roughness: 0.8 });
  const bladeMat = std('#e9dfc8', { roughness: 0.75 });
  const rust = std('#b4543c', { roughness: 0.7 });
  // four slightly tilted legs
  for (const [dx, dz] of [
    [-0.75, -0.75],
    [0.75, -0.75],
    [-0.75, 0.75],
    [0.75, 0.75],
  ]) {
    group.add(mesh(new THREE.CylinderGeometry(0.055, 0.075, 5.4, 6), lattice, { x: dx * 0.55, y: 2.7, z: dz * 0.55, rz: dx > 0 ? 0.16 : -0.16, rx: dz > 0 ? -0.16 : 0.16, cast: false }));
  }
  for (let k = 1; k <= 3; k++) {
    const w = 0.25 + k * 0.3;
    group.add(boxMesh(w * 2, 0.07, 0.07, lattice, { y: k * 1.3, z: w, cast: false }));
    group.add(boxMesh(w * 2, 0.07, 0.07, lattice, { y: k * 1.3, z: -w, cast: false }));
    group.add(boxMesh(0.07, 0.07, w * 2, lattice, { x: w, y: k * 1.3, cast: false }));
    group.add(boxMesh(0.07, 0.07, w * 2, lattice, { x: -w, y: k * 1.3, cast: false }));
  }
  group.add(boxMesh(0.55, 0.5, 0.55, lattice, { y: 5.55 }));
  // tail vane
  group.add(boxMesh(1.5, 0.07, 0.06, lattice, { x: -1.0, y: 5.55, z: -0.1, rz: 0.15, cast: false }));
  group.add(boxMesh(0.9, 0.8, 0.06, rust, { x: -1.9, y: 5.5, z: -0.1, cast: false }));
  // rotor faces +Z so it spins visibly from the camera side
  const rotor = new THREE.Group();
  rotor.position.set(0.18, 5.55, 0.45);
  rotor.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 10), lattice, { rx: Math.PI / 2 }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const blade = new THREE.Group();
    blade.rotation.z = a;
    blade.add(mesh(new THREE.BoxGeometry(0.12, 1.7, 0.045), bladeMat, { y: 1.35 }));
    blade.add(mesh(new THREE.BoxGeometry(0.32, 0.95, 0.035), bladeMat, { x: 0.16, y: 1.62 }));
    blade.add(mesh(new THREE.BoxGeometry(0.34, 0.1, 0.05), rust, { y: 0.55 }));
    rotor.add(blade);
  }
  group.add(rotor);
  runtime.spinners.push({ object: rotor, speed: rng.range(0.9, 1.6) });
  return group;
}

function makeCow(rng) {
  const group = new THREE.Group();
  const base = rng.pick(['#f0e7d8', '#d9b892', '#6b4a36', '#2e2b2a', '#c9a27a']);
  const spot = base === '#2e2b2a' ? '#151413' : rng.pick(['#5b4033', '#2f2a28', '#b5875a']);
  const mat = std(base, { roughness: 0.85 });
  const spotMat = std(spot, { roughness: 0.85 });
  group.add(mesh(new RoundedBoxGeometry(1.25, 0.72, 0.56, 2, 0.14), mat, { y: 0.92 }));
  group.add(mesh(new THREE.BoxGeometry(0.52, 0.34, 0.5), spotMat, { x: 0.1, y: 1.06, z: 0.03, sx: 1, cast: false }));
  group.add(mesh(new RoundedBoxGeometry(0.38, 0.36, 0.36, 2, 0.08), mat, { x: 0.8, y: 1.08, z: 0.06 }));
  group.add(mesh(new THREE.SphereGeometry(0.11, 8, 6), spotMat, { x: 0.94, y: 1.12, z: 0.18, cast: false }));
  for (const dz of [-0.2, 0.22]) group.add(mesh(new THREE.ConeGeometry(0.08, 0.2, 5), spotMat, { x: 0.72, y: 1.3, z: dz, rz: -0.5, cast: false }));
  for (const [dx, dz] of [
    [-0.42, -0.18],
    [-0.42, 0.18],
    [0.42, -0.18],
    [0.42, 0.18],
  ]) {
    group.add(mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.6, 6), spotMat, { x: dx, y: 0.3, z: dz, cast: false }));
  }
  group.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 5), spotMat, { x: -0.68, y: 0.82, z: 0, rz: 0.25, cast: false }));
  return group;
}

function makePalm(assets, rng) {
  const group = new THREE.Group();
  const trunkMat = std('#6f5742', { roughness: 0.85 });
  const leafMat = std('#2f5f4f', { roughness: 0.75, side: THREE.DoubleSide, emissive: '#0a1f1a', emissiveIntensity: 0.25 });
  const leafMat2 = std('#3f7358', { roughness: 0.75, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    group.add(mesh(new THREE.CylinderGeometry(0.16 - i * 0.018, 0.2 - i * 0.018, 1.25, 7), trunkMat, { x: i * 0.13, y: 0.6 + i * 1.15, rz: -0.1, cast: false }));
  }
  const topX = 0.65;
  const topY = 5.65;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const leaf = new THREE.Group();
    leaf.position.set(topX, topY, 0);
    leaf.rotation.y = a;
    leaf.rotation.z = rng.range(-0.42, -0.1);
    leaf.add(mesh(new THREE.BoxGeometry(2.1, 0.07, 0.46), i % 2 ? leafMat : leafMat2, { x: 1.05, y: 0.2, ry: -0.25, cast: false }));
    leaf.add(mesh(new THREE.BoxGeometry(1.2, 0.065, 0.32), i % 2 ? leafMat2 : leafMat, { x: 2.3, y: -0.15, ry: 0.25, rz: -0.35, cast: false }));
    group.add(leaf);
  }
  return group;
}

// Tall station nameboard on two posts so it clears the train roof and reads while the world moves.
function makeStationBoard(assets, signMat) {
  const group = new THREE.Group();
  const navy = assets.mats.navy;
  const cream = assets.mats.cream;
  const steel = std('#75828f', { roughness: 0.48, metalness: 0.58 });
  for (const dx of [-1.5, 1.5]) {
    group.add(mesh(new THREE.CylinderGeometry(0.07, 0.095, 5.65, 8), steel, { x: dx, y: 2.825, cast: false }));
    group.add(boxMesh(0.52, 0.18, 0.52, cream, { x: dx, y: 0.09, cast: false }));
    group.add(boxMesh(0.1, 0.1, 0.86, steel, { x: dx, y: 5.02, z: 0.36, rx: -0.58, cast: false }));
  }
  // board frame + face
  group.add(boxMesh(4.24, 1.5, 0.12, navy, { y: 5.36, z: -0.02, cast: false }));
  const face = mesh(new THREE.PlaneGeometry(3.92, 1.32), signMat, { y: 5.36, z: 0.055, cast: false });
  group.add(face);
  group.add(boxMesh(4.5, 0.13, 0.3, navy, { y: 6.16, z: 0.04, cast: false }));
  group.add(boxMesh(4.5, 0.1, 0.24, cream, { y: 4.58, z: 0.04, cast: false }));
  // warm strip lamps under the top cornice
  for (const dx of [-1.35, 0, 1.35]) group.add(boxMesh(0.46, 0.06, 0.12, assets.mats.warmLamp, { x: dx, y: 6.04, z: 0.16, cast: false }));
  const gl = glowSprite('#ffd992', 4.4, 0.26);
  gl.position.set(0, 5.46, 0.28);
  group.add(gl);
  return { group, face };
}

function makeHouse(assets, rng, runtime) {
  const group = new THREE.Group();
  const wallColors = ['#e6d6bb', '#d8c5b2', '#e9c7a6', '#c9d2d4', '#d6b59c', '#e8dfcf'];
  const roofColors = ['#9a4a38', '#7a4d3d', '#b5623c', '#606a72', '#8b3f36'];
  const wall = std(rng.pick(wallColors), { roughness: 0.85 });
  const roof = std(rng.pick(roofColors), { roughness: 0.8 });
  const trim = std('#f3ecdf', { roughness: 0.7 });
  const w = rng.range(3.4, 5.4);
  const h = rng.range(2.4, 6.4);
  const d = rng.range(2.6, 3.8);
  group.add(boxMesh(w, h, d, wall, { y: h / 2 }));
  // flat roof with parapet or low gable
  group.add(boxMesh(w + 0.3, 0.22, d + 0.3, roof, { y: h + 0.1 }));
  group.add(boxMesh(w * 0.35, 0.7, d * 0.35, trim, { x: -w * 0.2, y: h + 0.5, z: -0.2, cast: false }));
  // awning & shop door
  group.add(boxMesh(w * 0.78, 0.18, 0.9, roof, { y: 2.35, z: d / 2 + 0.3, rx: 0.25, cast: false }));
  // windows with emissive panes
  const lit = rng.chance(0.65);
  const paneMat = new THREE.MeshStandardMaterial({ color: lit ? '#ffd68c' : '#20364f', emissive: lit ? '#ffbe62' : '#0c1c30', emissiveIntensity: lit ? 0.25 : 0.1, roughness: 0.3, metalness: 0.2 });
  if (lit) runtime.emissives.push({ mat: paneMat, max: 2.0, min: 0.2 });
  const cols = Math.max(2, Math.round(w / 1.5));
  const rows = Math.max(1, Math.floor((h - 1.4) / 1.5));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = -w / 2 + (c + 0.5) * (w / cols);
      const wy = 1.9 + r * 1.45;
      if (wy > h - 0.7) continue;
      group.add(boxMesh(0.62, 0.82, 0.08, paneMat, { x: wx, y: wy, z: d / 2 + 0.02, cast: false }));
      group.add(boxMesh(0.74, 0.08, 0.12, trim, { x: wx, y: wy - 0.46, z: d / 2 + 0.04, cast: false }));
    }
  }
  group.add(boxMesh(0.95, 1.8, 0.09, std('#3c2a20', { roughness: 0.7 }), { x: 0, y: 0.9, z: d / 2 + 0.03, cast: false }));
  return group;
}

function makeCityBuilding(assets, variant, w, h, d, runtime, seed) {
  const group = new THREE.Group();
  const tex = makeCityBuildingTextures(variant, seed);
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissiveMap: tex.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.2,
    roughness: 0.82,
    metalness: 0.05,
  });
  runtime.emissives.push({ mat, max: 1.0, min: 0.12 });
  const sideMat = std('#2e3c50', { roughness: 0.85 });
  const roofMat = std('#1d2b3c', { roughness: 0.8 });
  group.add(mesh(new THREE.BoxGeometry(w, h, d), [sideMat, sideMat, roofMat, sideMat, mat, sideMat], { y: h / 2 }));
  // rooftop details
  group.add(boxMesh(w * 0.3, 0.8, d * 0.3, roofMat, { x: -w * 0.2, y: h + 0.4, z: -0.3, cast: false }));
  group.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5), std('#8c9aa8', { roughness: 0.4, metalness: 0.6 }), { x: w * 0.25, y: h + 1.1, z: -0.2, cast: false }));
  // awning at street level
  group.add(boxMesh(w * 0.86, 0.2, 0.7, std(variant % 2 ? '#b64030' : '#22528a', { roughness: 0.65 }), { y: 2.45, z: d / 2 + 0.25, rx: 0.22, cast: false }));
  return group;
}

// ------------------------------------------------------------------ traveling scenery layers
// Every scenic layer below is a periodic strip of tiles that wraps around the camera. The train
// stays in its own coordinates, so a non-zero train speed makes the whole landscape stream past.

const SCENERY_HALF = 64;

const ZONES = {
  pampa: {
    fieldP: 0.26,
    ground: '#5b6a4c',
    trees: { count: 13, period: 132, z: [11.5, 56], paletteP: 0.2 },
    poplars: { rows: 2, period: 168, z: [11.5, 25], paletteP: 0.2 },
    wheat: { count: 28, period: 104, paletteP: 0.26 },
    estancias: { count: 1, period: 178, z: [14, 24] },
    windmills: { count: 1, period: 208, z: [15, 22] },
    cows: { count: 2, period: 124, z: [7.5, 17] },
    houses: null,
    city: null,
    palms: null,
    fence: true,
    poles: true,
    stationBoard: true,
  },
  suburb: {
    fieldP: 0.62,
    ground: '#3c4e45',
    trees: { count: 7, period: 132, z: [12, 52], paletteP: 0.56 },
    poplars: { rows: 1, period: 168, z: [11.5, 25], paletteP: 0.56 },
    wheat: null,
    estancias: { count: 1, period: 224, z: [14, 24] },
    windmills: { count: 1, period: 252, z: [15, 22] },
    cows: { count: 1, period: 156, z: [8, 17] },
    houses: { count: 2, period: 142, z: [11, 24] },
    city: { count: 2, period: 174, z: [27, 40] },
    palms: { count: 1, period: 158, z: [6.5, 12] },
    fence: true,
    poles: true,
    stationBoard: true,
  },
  city: {
    fieldP: 0.97,
    ground: '#1d3040',
    trees: { count: 4, period: 140, z: [32, 58], paletteP: 0.88 },
    poplars: null,
    wheat: null,
    estancias: null,
    windmills: null,
    cows: null,
    houses: null,
    city: { count: 4, period: 148, z: [19.5, 42] },
    palms: { count: 2, period: 128, z: [6.5, 12.5] },
    fence: false,
    poles: true,
    stationBoard: false,
  },
};

const ZONE_BY_STAGE = Object.freeze({ roof: 'pampa', interior: 'suburb', engine: 'city' });

function addTravelLayer(world, runtime, group, period, halfSpan = SCENERY_HALF) {
  world.add(group);
  runtime.travelLayers.push({ group, period, halfSpan });
  return group;
}

function tileSeed(rng) {
  return (rng.next() * 0xffffffff) >>> 0;
}

function scaledCount(count, quality) {
  if (!count) return 0;
  return Math.max(1, Math.round(count * (quality === 'baja' ? 0.65 : 1)));
}

function poplarColor(p, rng) {
  if (p < 0.34) return rng.pick(['#4e7a41', '#557f45', '#456f3c']);
  if (p < 0.8) return rng.pick(['#3d5d45', '#365444', '#486650']);
  return rng.pick(['#27424a', '#2d4b52', '#223b42']);
}

function addFieldLayers(world, runtime, cfg, rng) {
  const palette = fieldPalette(cfg.fieldP);
  const rowTex = makeFieldRowTexture();
  const rows = [
    { zc: -8.2, depth: 10.4, seg: 24, cells: 4, key: 'near', half: 44 },
    { zc: -25.5, depth: 24.6, seg: 36, cells: 4, key: 'mid', half: 56 },
    { zc: -55, depth: 34.5, seg: 52, cells: 4, key: 'far', half: 68 },
  ];
  for (const row of rows) {
    const period = row.seg * row.cells;
    const copies = copiesForLayer(period, row.half);
    const cols = palette[row.key];
    const mats = [];
    for (let i = 0; i < row.cells; i++) {
      const col = C(cols[(i * 3 + rng.int(0, cols.length - 1)) % cols.length]);
      mats.push(new THREE.MeshStandardMaterial({ map: rowTex, color: col, roughness: 0.95, metalness: 0 }));
    }
    const group = new THREE.Group();
    for (let k = 0; k < copies; k++) {
      for (let i = 0; i < row.cells; i++) {
        const x = k * period + i * row.seg + row.seg / 2;
        group.add(boxMesh(row.seg + 0.12, 0.28, row.depth, mats[i], { x, y: -0.14, z: row.zc, cast: false }));
      }
    }
    addTravelLayer(world, runtime, group, period, row.half);
  }
}

function addSleeperLayer(world, runtime) {
  const spacing = 1.25;
  const perTile = 40;
  const period = spacing * perTile;
  const half = 42;
  const copies = copiesForLayer(period, half);
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.24, 0.13, 2.55),
    std('#5c4636', { roughness: 0.9 }),
    perTile * copies,
  );
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let k = 0; k < copies; k++) {
    for (let i = 0; i < perTile; i++) {
      dummy.position.set(k * period + i * spacing + 0.4, 0.065, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleepers.setMatrixAt(idx++, dummy.matrix);
    }
  }
  sleepers.instanceMatrix.needsUpdate = true;
  sleepers.receiveShadow = true;
  sleepers.frustumCulled = false;
  const group = new THREE.Group();
  group.add(sleepers);
  addTravelLayer(world, runtime, group, period, half);
}

function addFencePostsLayer(world, runtime) {
  const spacing = 3.2;
  const perTile = 30;
  const period = spacing * perTile;
  const half = 38;
  const copies = copiesForLayer(period, half);
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.12, 1.08, 0.12),
    std('#d6ccb8', { roughness: 0.85 }),
    perTile * copies,
  );
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let k = 0; k < copies; k++) {
    for (let i = 0; i < perTile; i++) {
      dummy.position.set(k * period + i * spacing + 0.8, 0.54, -2.95);
      dummy.rotation.set(0, 0, 0.02 * Math.sin(i * 1.3));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(idx++, dummy.matrix);
    }
  }
  posts.instanceMatrix.needsUpdate = true;
  posts.frustumCulled = false;
  const group = new THREE.Group();
  group.add(posts);
  addTravelLayer(world, runtime, group, period, half);
}

function addTelegraphLayer(world, runtime) {
  const spacing = 29;
  const perTile = 4;
  const period = spacing * perTile;
  const half = 42;
  const copies = copiesForLayer(period, half);
  const group = new THREE.Group();
  const poleMat = std('#4e3929', { roughness: 0.88 });
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 6.2, 7);
  const insulatorGeo = new THREE.CylinderGeometry(0.055, 0.07, 0.22, 6);
  const insulatorMat = std('#d8d2c3', { roughness: 0.6 });
  const wireMat = new THREE.LineBasicMaterial({ color: '#2b2620', transparent: true, opacity: 0.75 });
  for (let k = 0; k < copies; k++) {
    const base = k * period;
    for (let i = 0; i < perTile; i++) {
      const px = base + 14.5 + i * spacing;
      group.add(mesh(poleGeo, poleMat, { x: px, y: 3.1, z: -4.7, cast: false }));
      group.add(boxMesh(0.13, 0.13, 2.3, poleMat, { x: px, y: 5.55, z: -4.7, cast: false }));
      for (const dz of [-0.95, 0, 0.95]) {
        group.add(mesh(insulatorGeo, insulatorMat, { x: px, y: 5.72, z: -4.7 + dz, cast: false }));
      }
    }
    // sagging wires, including the span that connects to the first pole of the next tile
    for (let i = 0; i < perTile; i++) {
      const x1 = base + 14.5 + i * spacing;
      const x2 = x1 + spacing;
      for (const dz of [-0.95, 0.95]) {
        const pts = [];
        for (let s = 0; s <= 8; s++) {
          const t = s / 8;
          pts.push(new THREE.Vector3(x1 + (x2 - x1) * t, 5.78 - 0.75 * 4 * t * (1 - t), -4.7 + dz));
        }
        group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
      }
    }
  }
  addTravelLayer(world, runtime, group, period, half);
}

function addTreeLayer(world, runtime, rng, trees, quality) {
  if (!trees) return;
  const period = trees.period;
  const half = SCENERY_HALF;
  const copies = copiesForLayer(period, half);
  const perTile = scaledCount(trees.count, quality);
  const items = [];
  let guard = 0;
  while (items.length < perTile && guard++ < perTile * 20) {
    const x = rng.range(2, period - 2);
    const z = -rng.range(trees.z[0], trees.z[1]);
    const s = rng.range(0.78, 1.46);
    items.push({
      x,
      z,
      s,
      sy: s * rng.range(0.9, 1.2),
      rot: rng.range(0, Math.PI * 2),
      col: C(treeColors(trees.paletteP, rng)).multiplyScalar(rng.range(0.82, 1.1)),
    });
  }
  if (!items.length) return;
  const n = items.length * copies;
  const dummy = new THREE.Object3D();
  const trunkGeo = new THREE.CylinderGeometry(0.17, 0.32, 2.3, 6);
  trunkGeo.translate(0, 1.15, 0);
  const canopyGeo = new THREE.IcosahedronGeometry(1.5, 1);
  canopyGeo.scale(1.22, 0.9, 1.05);
  canopyGeo.translate(0, 3.1, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, std('#5b4230', { roughness: 0.9 }), n);
  const canopies = new THREE.InstancedMesh(canopyGeo, std('#ffffff', { roughness: 0.86, color: 0xffffff }), n);
  canopies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  let idx = 0;
  for (let k = 0; k < copies; k++) {
    for (const it of items) {
      dummy.position.set(k * period + it.x, 0, it.z);
      dummy.rotation.set(0, it.rot, 0);
      dummy.scale.set(it.s, it.sy, it.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      canopies.setMatrixAt(idx, dummy.matrix);
      canopies.setColorAt(idx, it.col);
      idx++;
    }
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  canopies.instanceColor.needsUpdate = true;
  trunks.frustumCulled = false;
  canopies.frustumCulled = false;
  const group = new THREE.Group();
  group.add(trunks, canopies);
  addTravelLayer(world, runtime, group, period, half);
}

function addPoplarLayer(world, runtime, rng, poplars, quality) {
  if (!poplars) return;
  const period = poplars.period;
  const half = 54;
  const copies = copiesForLayer(period, half);
  const rows = Math.max(1, Math.round(poplars.rows * (quality === 'baja' ? 0.7 : 1)));
  const items = [];
  for (let r = 0; r < rows; r++) {
    const gx = rng.range(7, period - 7);
    const gz = -rng.range(poplars.z[0], poplars.z[1]);
    const rowLen = rng.int(4, 5);
    for (let i = 0; i < rowLen; i++) {
      const s = rng.range(0.85, 1.2);
      items.push({
        x: gx + (i - (rowLen - 1) / 2) * 2.0,
        z: gz + rng.range(-0.3, 0.3),
        s,
        sy: s * rng.range(1.0, 1.3),
        rot: rng.range(0, 6),
        col: C(poplarColor(poplars.paletteP, rng)).multiplyScalar(rng.range(0.82, 1.08)),
      });
    }
  }
  if (!items.length) return;
  const n = items.length * copies;
  const dummy = new THREE.Object3D();
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.18, 2.2, 5);
  trunkGeo.translate(0, 1.1, 0);
  const leafGeo = new THREE.ConeGeometry(0.8, 3.1, 7);
  leafGeo.translate(0, 3.65, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, std('#634a36', { roughness: 0.9 }), n);
  const leaves = new THREE.InstancedMesh(leafGeo, std('#ffffff', { roughness: 0.86 }), n);
  leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  let idx = 0;
  for (let k = 0; k < copies; k++) {
    for (const it of items) {
      dummy.position.set(k * period + it.x, 0, it.z);
      dummy.rotation.set(0, it.rot, 0);
      dummy.scale.set(it.s, it.sy, it.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      leaves.setMatrixAt(idx, dummy.matrix);
      leaves.setColorAt(idx, it.col);
      idx++;
    }
  }
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  leaves.instanceColor.needsUpdate = true;
  trunks.frustumCulled = false;
  leaves.frustumCulled = false;
  const group = new THREE.Group();
  group.add(trunks, leaves);
  addTravelLayer(world, runtime, group, period, half);
}

function addWheatLayer(world, runtime, rng, wheat, quality) {
  if (!wheat) return;
  const period = wheat.period;
  const half = 42;
  const copies = copiesForLayer(period, half);
  const perTile = scaledCount(wheat.count, quality);
  const items = [];
  for (let i = 0; i < perTile; i++) {
    const s = rng.range(0.75, 1.55);
    const p = wheat.paletteP;
    items.push({
      x: rng.range(1, period - 1),
      z: -rng.range(3.6, 11),
      s,
      rot: rng.range(0, 6),
      col: C(rng.pick(p < 0.5 ? ['#d4b55b', '#c4a44e', '#a9a04e', '#e0c36a'] : ['#8d8550', '#7d7a4c', '#9a8a54'])),
    });
  }
  if (!items.length) return;
  const n = items.length * copies;
  const dummy = new THREE.Object3D();
  const geo = new THREE.ConeGeometry(0.11, 0.72, 3);
  geo.translate(0, 0.36, 0);
  const meshInst = new THREE.InstancedMesh(geo, std('#ffffff', { roughness: 0.9 }), n);
  meshInst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  let idx = 0;
  for (let k = 0; k < copies; k++) {
    for (const it of items) {
      dummy.position.set(k * period + it.x, 0, it.z);
      dummy.scale.set(it.s, it.s, it.s);
      dummy.rotation.set(0, it.rot, 0);
      dummy.updateMatrix();
      meshInst.setMatrixAt(idx, dummy.matrix);
      meshInst.setColorAt(idx, it.col);
      idx++;
    }
  }
  meshInst.instanceMatrix.needsUpdate = true;
  meshInst.instanceColor.needsUpdate = true;
  meshInst.frustumCulled = false;
  const group = new THREE.Group();
  group.add(meshInst);
  addTravelLayer(world, runtime, group, period, half);
}

// Builds `copiesForLayer` identical copies of an object tile. `items` are tile-local descriptors
// (including a seed so every copy is built with the same look), and `build(item)` must return an
// Object3D already positioned at the item's tile-local x/y/z.
function addObjectLayer(world, runtime, { period, half = SCENERY_HALF, items, build }) {
  const copies = copiesForLayer(period, half);
  const group = new THREE.Group();
  for (let k = 0; k < copies; k++) {
    for (const it of items) {
      const obj = build(it, k);
      obj.position.x += k * period;
      group.add(obj);
    }
  }
  addTravelLayer(world, runtime, group, period, half);
  return group;
}

function addObjectSceneryLayers(world, assets, runtime, rng, cfg, quality) {
  // estancias with water tanks and silos
  if (cfg.estancias) {
    const c = cfg.estancias;
    const items = [];
    for (let i = 0; i < c.count; i++) {
      items.push({
        x: ((i + 0.22 + rng.range(0, 0.56)) / c.count) * c.period,
        z: -rng.range(c.z[0], c.z[1]),
        rot: rng.range(-0.2, 0.2),
        scale: rng.range(1.05, 1.45),
        seed: tileSeed(rng),
      });
    }
    addObjectLayer(world, runtime, {
      period: c.period,
      half: 56,
      items,
      build: (it) => {
        const g = makeEstancia(assets, new Rng(it.seed), runtime.emissives);
        g.position.set(it.x, 0, it.z);
        g.rotation.y = it.rot;
        g.scale.setScalar(it.scale);
        return g;
      },
    });
  }

  // windmills (each copy registers its own spinning rotor)
  if (cfg.windmills) {
    const c = cfg.windmills;
    const items = [];
    for (let i = 0; i < c.count; i++) {
      items.push({
        x: ((i + 0.3 + rng.range(0, 0.4)) / c.count) * c.period,
        z: -rng.range(c.z[0], c.z[1]),
        rot: rng.range(-0.2, 0.2),
        scale: rng.range(0.85, 1.1),
        seed: tileSeed(rng),
      });
    }
    addObjectLayer(world, runtime, {
      period: c.period,
      half: 56,
      items,
      build: (it) => {
        const g = makeWindmill(assets, new Rng(it.seed), runtime);
        g.position.set(it.x, 0, it.z);
        g.rotation.y = it.rot;
        g.scale.setScalar(it.scale);
        return g;
      },
    });
  }

  // cattle
  if (cfg.cows) {
    const c = cfg.cows;
    const items = [];
    const count = scaledCount(c.count, quality);
    for (let i = 0; i < count; i++) {
      items.push({
        x: ((i + 0.15 + rng.range(0, 0.7)) / count) * c.period,
        z: -rng.range(c.z[0], c.z[1]),
        rot: rng.range(-0.5, 0.5) + (rng.chance(0.5) ? 0 : Math.PI),
        scale: rng.range(0.9, 1.15),
        seed: tileSeed(rng),
      });
    }
    addObjectLayer(world, runtime, {
      period: c.period,
      half: 46,
      items,
      build: (it) => {
        const g = makeCow(new Rng(it.seed));
        g.position.set(it.x, 0, it.z);
        g.rotation.y = it.rot;
        g.scale.setScalar(it.scale);
        return g;
      },
    });
  }

  // suburban houses with lit windows
  if (cfg.houses) {
    const c = cfg.houses;
    const items = [];
    for (let i = 0; i < c.count; i++) {
      items.push({
        x: ((i + 0.5 + rng.range(-0.3, 0.3)) / c.count) * c.period,
        z: -rng.range(c.z[0], c.z[1]),
        rot: rng.range(-0.08, 0.08),
        seed: tileSeed(rng),
      });
    }
    addObjectLayer(world, runtime, {
      period: c.period,
      half: 56,
      items,
      build: (it) => {
        const g = makeHouse(assets, new Rng(it.seed), runtime);
        g.position.set(it.x, 0, it.z);
        g.rotation.y = it.rot;
        return g;
      },
    });
  }

  // city blocks / coastal skyline
  if (cfg.city) {
    const c = cfg.city;
    const count = scaledCount(c.count, quality);
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({
        x: ((i + 0.5 + rng.range(-0.28, 0.28)) / count) * c.period,
        z: -rng.range(c.z[0], c.z[1]),
        variant: rng.int(0, 5),
        w: rng.range(4.2, 7.0),
        h: rng.range(6.2, 12.8),
        d: rng.range(3.4, 5.0),
        seed: rng.int(1, 99),
      });
    }
    addObjectLayer(world, runtime, {
      period: c.period,
      half: 66,
      items,
      build: (it) => {
        const g = makeCityBuilding(assets, it.variant, it.w, it.h, it.d, runtime, it.seed);
        g.position.set(it.x, 0, it.z);
        return g;
      },
    });
  }

  // palms along the coast
  if (cfg.palms) {
    const c = cfg.palms;
    const count = scaledCount(c.count, quality);
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({
        x: ((i + 0.2 + rng.range(0, 0.6)) / count) * c.period,
        z: -rng.range(c.z[0], c.z[1]),
        rot: rng.range(-0.7, 0.7),
        scale: rng.range(0.85, 1.2),
        seed: tileSeed(rng),
      });
    }
    addObjectLayer(world, runtime, {
      period: c.period,
      half: 46,
      items,
      build: (it) => {
        const g = makePalm(assets, new Rng(it.seed));
        g.position.set(it.x, 0, it.z);
        g.rotation.y = it.rot;
        g.scale.setScalar(it.scale);
        return g;
      },
    });
  }

  // passing station nameboards: all copies share the material of the HUD's "próxima estación"
  if (cfg.stationBoard) {
    const mats = STATIONS.map((st) => {
      const tex = makeStationSignTexture(st.name, st.km);
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
        metalness: 0.05,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 0.26,
      });
    });
    const meshes = [];
    runtime.stationBoards = { mats, meshes, current: -1 };
    const period = 236;
    const items = [{ x: rng.range(24, period - 24) }];
    addObjectLayer(world, runtime, {
      period,
      half: 46,
      items,
      build: (it) => {
        const { group, face } = makeStationBoard(assets, mats[0]);
        group.position.set(it.x, 0, -4.35);
        meshes.push(face);
        return group;
      },
    });
  }
}

function addAmbientDust(world, { xMin, xMax, rng, runtime }) {
  const count = 140;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rng.range(xMin, xMax);
    pos[i * 3 + 1] = rng.range(0.8, 8.5);
    pos[i * 3 + 2] = rng.range(-1.5, 5.5);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: softDotTexture(),
    color: '#ffe2a8',
    size: 0.13,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  world.add(points);
  runtime.ambient = { points, mat };
}

/** Keeps every passing station nameboard in sync with the HUD's next station. */
export function updateStationBoards(runtime, progress) {
  const boards = runtime?.stationBoards;
  if (!boards || !boards.meshes?.length) return;
  const { next } = stationAt(progress);
  let idx = STATIONS.findIndex((s) => s.name === next.name);
  if (idx < 0) idx = STATIONS.length - 1;
  if (boards.current === idx) return;
  boards.current = idx;
  const mat = boards.mats[idx] ?? boards.mats[boards.mats.length - 1];
  for (const face of boards.meshes) face.material = mat;
}

// Advance warning board that travels ahead of each bridge (closer to the player, so it passes first).
function makeBridgeWarningBoard(assets, signMat) {
  const group = new THREE.Group();
  const steel = assets.mats.gantrySteel;
  const hazard = assets.mats.hazard;
  const dark = assets.mats.dark;
  for (const dx of [-1.5, 1.5]) {
    group.add(boxMesh(0.14, 6.35, 0.14, steel, { x: dx, y: 3.175, z: 0, cast: false }));
    group.add(boxMesh(0.5, 0.2, 0.5, dark, { x: dx, y: 0.1, z: 0, cast: false }));
  }
  // hazard-striped frame + warning face
  group.add(boxMesh(4.5, 1.76, 0.12, hazard, { y: 6.1, z: -0.03, cast: false }));
  group.add(mesh(new THREE.PlaneGeometry(4.26, 1.6), signMat, { y: 6.1, z: 0.045, cast: false }));
  for (const dx of [-1.92, 1.92]) {
    group.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), assets.mats.beacon, { x: dx, y: 7.06, z: 0.08, cast: false }));
  }
  const gl = glowSprite('#ffb13b', 5.2, 0.27);
  gl.position.set(0, 6.15, 0.3);
  group.add(gl);
  return group;
}

/**
 * Roof overpasses + advance warning boards as one periodic travel layer. Its clock is the sim's
 * `bridgeClock` (not the decorative travel offset), so the bridge you see is exactly the bridge
 * that can hit the runner. `firstWorld` is the world x of the first bridge when the clock is 0.
 */
export function addBridgeLayer(world, assets, runtime, { period, warnLead, firstWorld, halfSpan = 34 }) {
  const copies = copiesForLayer(period, halfSpan);
  const group = new THREE.Group();
  const bridgeLocal = wrap(firstWorld, period);
  const signLocal = wrap(firstWorld + warnLead, period);
  const warnTex = makeBridgeWarningTexture();
  const warnMat = new THREE.MeshStandardMaterial({
    map: warnTex,
    roughness: 0.55,
    metalness: 0.08,
    emissive: '#ffffff',
    emissiveMap: warnTex,
    emissiveIntensity: 0.3,
  });
  for (let k = 0; k < copies; k++) {
    const bridge = createGantry({ halfW: GANTRY_HALF_W, bottom: GANTRY_BOTTOM, x: 0, label: '¡AGACHATE!' }, assets);
    bridge.group.position.x = bridgeLocal + k * period;
    group.add(bridge.group);
    const sign = makeBridgeWarningBoard(assets, warnMat);
    sign.position.set(signLocal + k * period, 0, -4.25);
    group.add(sign);
  }
  world.add(group);
  runtime.travelLayers.push({ group, period, halfSpan, clock: 'bridge' });
  return group;
}

export function buildBackdrop(world, assets, opts) {
  const { stage, xMin, xMax, pEnd, rng, runtime, quality = 'alta' } = opts;
  const length = xMax - xMin;
  const midX = (xMin + xMax) / 2;
  const cfg = ZONES[ZONE_BY_STAGE[stage] ?? 'pampa'];
  runtime.travelLayers = runtime.travelLayers ?? [];
  runtime.stationBoards = null;

  // base safety ground under everything
  world.add(boxMesh(length + 160, 0.4, 190, std(cfg.ground, { roughness: 0.95 }), { x: midX, y: -0.42, z: -85, cast: false }));

  // streaming patchwork fields (periodic strips at three depths)
  addFieldLayers(world, runtime, cfg, rng);

  // coastal sea backdrop
  if (pEnd > 0.82) {
    const seaTex = makeSeaTexture();
    seaTex.wrapS = THREE.RepeatWrapping;
    seaTex.repeat.set(2, 1);
    const seaMat = new THREE.MeshBasicMaterial({ map: seaTex, fog: true });
    const sea = mesh(new THREE.PlaneGeometry(360, 22), seaMat, { x: midX - 20, y: 8.4, z: -88, cast: false });
    world.add(sea);
    runtime.sea = { mesh: sea, mat: seaMat };
    // beach strip
    world.add(boxMesh(200, 0.25, 10, std('#c9b58f', { roughness: 0.95 }), { x: xMin - 14, y: 0.04, z: -70, cast: false }));
  }

  // ballast bed (its texture scrolls) + static rails + wrapped sleepers
  const ballastMat = new THREE.MeshStandardMaterial({ map: assets.tex.ballast, roughness: 0.95, metalness: 0 });
  assets.tex.ballast.wrapS = THREE.RepeatWrapping;
  assets.tex.ballast.wrapT = THREE.RepeatWrapping;
  assets.tex.ballast.repeat.set(length / 4.2, 2.2);
  assets.tex.ballast.offset.set(0, 0);
  runtime.ballastTex = assets.tex.ballast;
  world.add(boxMesh(length, 0.3, 4.3, ballastMat, { x: midX, y: -0.15, z: 0, receive: true, cast: false }));
  addSleeperLayer(world, runtime);

  const railMat = std('#8b98a2', { roughness: 0.3, metalness: 0.88 });
  for (const rz of [-0.79, 0.79]) {
    world.add(boxMesh(length, 0.14, 0.12, railMat, { x: midX, y: 0.17, z: rz, cast: true }));
    world.add(boxMesh(length, 0.08, 0.22, std('#4c3e33', { roughness: 0.85 }), { x: midX, y: 0.1, z: rz, cast: false }));
  }

  // fence rails (continuous) + streaming posts
  if (cfg.fence) {
    const fenceMat = std('#c3b8a2', { roughness: 0.88 });
    world.add(boxMesh(length, 0.085, 0.065, fenceMat, { x: midX, y: 0.86, z: -2.95, cast: false }));
    world.add(boxMesh(length, 0.085, 0.065, fenceMat, { x: midX, y: 0.48, z: -2.95, cast: false }));
    addFencePostsLayer(world, runtime);
  }

  // telegraph poles & sagging wires
  if (cfg.poles) addTelegraphLayer(world, runtime);

  // trees, poplars, wheat, buildings, palms and station nameboards
  addTreeLayer(world, runtime, rng, cfg.trees, quality);
  addPoplarLayer(world, runtime, rng, cfg.poplars, quality);
  addWheatLayer(world, runtime, rng, cfg.wheat, quality);
  addObjectSceneryLayers(world, assets, runtime, rng, cfg, quality);
  addAmbientDust(world, { xMin, xMax, rng, runtime });

  // the big illuminated MAR DEL PLATA sign on a hotel roof (fixed destination set-piece)
  if (stage === 'engine') {
    const signTex = makeCitySignTexture('MAR DEL PLATA');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, fog: false });
    const sign = mesh(new THREE.PlaneGeometry(11.4, 2.85), signMat, { x: -9.5, y: 7.45, z: -14.2, ry: 0.06, cast: false });
    world.add(sign);
    const frameMat = std('#162335', { roughness: 0.6, metalness: 0.4 });
    world.add(boxMesh(11.8, 0.16, 0.25, frameMat, { x: -9.5, y: 8.92, z: -14.3, ry: 0.06, cast: false }));
    world.add(boxMesh(11.8, 0.16, 0.25, frameMat, { x: -9.5, y: 5.98, z: -14.3, ry: 0.06, cast: false }));
    for (const dx of [-4.4, 0, 4.4]) world.add(boxMesh(0.18, 1.6, 0.18, frameMat, { x: -9.5 + dx, y: 5.2, z: -14.35, cast: false }));
    const gl = glowSprite('#ffd27a', 12, 0.26);
    gl.position.set(-9.5, 7.5, -14.6);
    world.add(gl);
    // hotel tower under the sign
    const hotel = makeCityBuilding(assets, 1, 12.5, 9.0, 6, runtime, 5);
    hotel.position.set(-10.5, 0, -18.2);
    world.add(hotel);
  }
}

// ------------------------------------------------------------------ env sampling
const ENV_KEYS = [
  {
    p: 0.0,
    top: '#153b88',
    horizon: '#ffb055',
    bottom: '#ef8a4c',
    fog: '#efa866',
    sun: '#ffad42',
    sunDir: [0.27, 0.058, -0.96],
    sunSize: 0.046,
    sunIntensity: 2.8,
    hemiSky: '#bfe2ff',
    hemiGround: '#8b6b47',
    hemiIntensity: 0.95,
    ambient: '#ffd8b0',
    ambientIntensity: 0.25,
    night: 0.0,
    stars: 0.0,
    clouds: 0.7,
    cloudColor: '#ffd7bd',
    envIntensity: 0.3,
    exposure: 0.97,
  },
  {
    p: 0.25,
    top: '#1f3f8e',
    horizon: '#ff9a5c',
    bottom: '#d47262',
    fog: '#e59670',
    sun: '#ff9b3f',
    sunDir: [0.16, 0.018, -0.985],
    sunSize: 0.06,
    sunIntensity: 2.5,
    hemiSky: '#b9d8ff',
    hemiGround: '#785c47',
    hemiIntensity: 0.86,
    ambient: '#ffc79a',
    ambientIntensity: 0.24,
    night: 0.12,
    stars: 0.0,
    clouds: 0.78,
    cloudColor: '#ffc0a2',
    envIntensity: 0.3,
    exposure: 0.96,
  },
  {
    p: 0.45,
    top: '#2b2d7b',
    horizon: '#ff7a68',
    bottom: '#a34e78',
    fog: '#bf6a82',
    sun: '#ff7f55',
    sunDir: [-0.08, -0.028, -0.995],
    sunSize: 0.075,
    sunIntensity: 2.1,
    hemiSky: '#9d9be8',
    hemiGround: '#5e4250',
    hemiIntensity: 0.74,
    ambient: '#ff9c88',
    ambientIntensity: 0.22,
    night: 0.35,
    stars: 0.08,
    clouds: 0.72,
    cloudColor: '#ff9b96',
    envIntensity: 0.3,
    exposure: 0.95,
  },
  {
    p: 0.62,
    top: '#141c58',
    horizon: '#c2517f',
    bottom: '#503478',
    fog: '#6a4a86',
    sun: '#ff8f8a',
    sunDir: [-0.28, -0.07, -0.95],
    sunSize: 0.065,
    sunIntensity: 1.3,
    hemiSky: '#6f7fd0',
    hemiGround: '#3f334b',
    hemiIntensity: 0.62,
    ambient: '#c36a9a',
    ambientIntensity: 0.22,
    night: 0.66,
    stars: 0.35,
    clouds: 0.55,
    cloudColor: '#b065a0',
    envIntensity: 0.28,
    exposure: 0.95,
  },
  {
    p: 0.8,
    top: '#091633',
    horizon: '#2f4c8f',
    bottom: '#142b55',
    fog: '#1b3158',
    sun: '#dbe8ff',
    sunDir: [0.34, 0.24, -0.9],
    sunSize: 0.036,
    sunIntensity: 1.15,
    hemiSky: '#5069b6',
    hemiGround: '#1f2b43',
    hemiIntensity: 0.52,
    ambient: '#6f8bd4',
    ambientIntensity: 0.22,
    night: 1.0,
    stars: 0.9,
    clouds: 0.35,
    cloudColor: '#3e568c',
    envIntensity: 0.28,
    exposure: 0.96,
  },
  {
    p: 1.0,
    top: '#071330',
    horizon: '#2c4078',
    bottom: '#102545',
    fog: '#162b4c',
    sun: '#dbe8ff',
    sunDir: [0.42, 0.27, -0.86],
    sunSize: 0.04,
    sunIntensity: 1.2,
    hemiSky: '#5472bd',
    hemiGround: '#1d2a4a',
    hemiIntensity: 0.56,
    ambient: '#6f8bd4',
    ambientIntensity: 0.24,
    night: 1.0,
    stars: 1.0,
    clouds: 0.3,
    cloudColor: '#42558d',
    envIntensity: 0.28,
    exposure: 0.97,
  },
];

const COLOR_FIELDS = ['top', 'horizon', 'bottom', 'fog', 'sun', 'hemiSky', 'hemiGround', 'ambient', 'cloudColor'];
const NUM_FIELDS = ['sunSize', 'sunIntensity', 'hemiIntensity', 'ambientIntensity', 'night', 'stars', 'clouds', 'envIntensity', 'exposure'];

const _envCache = new Map();
function prepareKey(k) {
  if (_envCache.has(k)) return _envCache.get(k);
  const out = { ...k };
  for (const f of COLOR_FIELDS) out[f] = new THREE.Color(k[f]);
  out.sunDir = new THREE.Vector3(...k.sunDir).normalize();
  _envCache.set(k, out);
  return out;
}

const _scratch = {
  top: new THREE.Color(),
  horizon: new THREE.Color(),
  bottom: new THREE.Color(),
  fog: new THREE.Color(),
  sun: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  ambient: new THREE.Color(),
  cloudColor: new THREE.Color(),
  sunDir: new THREE.Vector3(),
};

/** Sample the environment at route progress p (0..1). Reuses one scratch object — copy values before keeping. */
export function sampleEnvironment(p) {
  const x = Math.max(0, Math.min(1, p));
  let i = 0;
  while (i < ENV_KEYS.length - 2 && x > ENV_KEYS[i + 1].p) i++;
  const a = prepareKey(ENV_KEYS[i]);
  const b = prepareKey(ENV_KEYS[i + 1]);
  const t = Math.max(0, Math.min(1, (x - a.p) / (b.p - a.p)));
  const s = Math.sin(t * Math.PI * 0.5);
  for (const f of COLOR_FIELDS) _scratch[f].copy(a[f]).lerp(b[f], s);
  for (const f of NUM_FIELDS) _scratch[f] = a[f] + (b[f] - a[f]) * t;
  _scratch.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
  return _scratch;
}

export { makeStationSignTexture, makePosterTexture };
