// Procedural low-poly 3D models: rolling stock, heroes, rojos, birds, pickups, hazards and the locomotive cab.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  ROOF_Y,
  ROOF_START_X,
  FLOOR_Y,
  CAR_LEN,
  STRAP_BAR_Y,
  ENGINE,
  GANTRY_BOTTOM,
} from '../game/constants.js';
import { glowTexture, makeLocoNumberTexture } from './textures.js';

export const CHAR_SCALE = 0.95;
const TAU = Math.PI * 2;

export function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.04, ...opts });
}

export function mesh(geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, cast = true, receive = false, name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (name) m.name = name;
  return m;
}

export function boxMesh(w, h, d, mat, pos = {}, opts = {}) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat, { ...pos, ...opts });
}

export function glowSprite(color = '#ffd36b', scale = 2, opacity = 0.55) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(scale);
  return s;
}

// ================================================================== rolling stock
export function createCoach({ carLabel, textures, length = CAR_LEN, width = 2.8, nightEmissives = [] }) {
  const group = new THREE.Group();
  group.name = `coach-${carLabel}`;

  const sideMat = new THREE.MeshStandardMaterial({
    map: textures.map,
    emissiveMap: textures.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.08,
    roughness: 0.5,
    metalness: 0.22,
  });
  nightEmissives.push({ mat: sideMat, max: 1.35, min: 0.08 });

  const roofMat = std('#aeb8c0', { roughness: 0.48, metalness: 0.42 });
  const whiteMat = std('#e3e6e6', { roughness: 0.55, metalness: 0.18 });
  const darkMat = std('#1b222b', { roughness: 0.65, metalness: 0.3 });
  const steel = std('#5f6a74', { roughness: 0.4, metalness: 0.75 });

  // main body: 1.0 .. 4.32, roof cap 4.32 .. 4.50
  const body = mesh(new THREE.BoxGeometry(length, 3.32, width), [whiteMat, whiteMat, roofMat, darkMat, sideMat, sideMat], {
    y: 2.66,
  });
  group.add(body);

  const roof = mesh(new THREE.BoxGeometry(length + 0.04, 0.18, width + 0.06), roofMat, { y: 4.41 });
  group.add(roof);
  // roof ribs (kept sparse for silhouette and draw-call budget)
  const ribMat = std('#8e9aa3', { roughness: 0.5, metalness: 0.4 });
  for (let i = 0; i < 5; i++) {
    const rx = -length / 2 + 2.0 + i * ((length - 4.0) / 4);
    group.add(mesh(new THREE.BoxGeometry(0.1, 0.045, width - 0.25), ribMat, { x: rx, y: ROOF_Y + 0.022, cast: false }));
  }
  // off-centre roof vents (kept clear of the running lane)
  for (const rx of [-length / 2 + 3.0, length / 2 - 3.0]) {
    group.add(mesh(new RoundedBoxGeometry(1.15, 0.2, 0.55, 2, 0.06), std('#8d99a2', { roughness: 0.5, metalness: 0.45 }), { x: rx, y: ROOF_Y + 0.1, z: -0.92 }));
    group.add(mesh(new THREE.BoxGeometry(0.8, 0.03, 0.34), std('#2c343d', { roughness: 0.7 }), { x: rx, y: ROOF_Y + 0.215, z: -0.92, cast: false }));
  }

  // underframe & equipment
  group.add(boxMesh(length - 0.5, 0.34, 2.3, darkMat, { y: 0.86 }));
  for (const bx of [-3.0, 2.7]) group.add(boxMesh(2.0, 0.42, 0.42, std('#182230', { roughness: 0.6, metalness: 0.25 }), { x: bx, y: 0.83, z: width / 2 - 0.12 }));
  // door steps & sill
  group.add(boxMesh(length - 0.2, 0.07, 0.1, steel, { y: 1.06, z: width / 2 + 0.03, cast: false }));

  // couplers
  for (const s of [-1, 1]) {
    group.add(boxMesh(0.5, 0.22, 0.3, darkMat, { x: s * (length / 2 + 0.14), y: 0.88 }));
    group.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10), steel, { x: s * (length / 2 + 0.18), y: 0.88, rx: Math.PI / 2 }));
  }

  // bogies + camera-side wheels (the far side is never seen; trimming them saves draw calls)
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.2, 16);
  wheelGeo.rotateX(Math.PI / 2);
  const wheelMat = std('#4b5762', { roughness: 0.36, metalness: 0.78 });
  const hubGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.225, 10);
  hubGeo.rotateX(Math.PI / 2);
  const markGeo = new THREE.BoxGeometry(0.08, 0.3, 0.24);
  const markMat = std('#ffcf4a', { roughness: 0.5, metalness: 0.2 });
  for (const bx of [-length / 2 + 3.6, length / 2 - 3.6]) {
    group.add(boxMesh(3.0, 0.32, 2.05, std('#202831', { roughness: 0.65, metalness: 0.35 }), { x: bx, y: 0.62 }));
    group.add(boxMesh(0.5, 0.4, 2.15, steel, { x: bx, y: 0.62, cast: false }));
    for (const wx of [bx - 0.95, bx + 0.95]) {
      const wheel = new THREE.Group();
      wheel.position.set(wx, 0.72, 1.03);
      wheel.add(mesh(wheelGeo, wheelMat, { cast: false }));
      wheel.add(mesh(hubGeo, markMat, { z: 0.012, cast: false }));
      group.add(wheel);
      wheels.push(wheel);
    }
  }

  return { group, wheels, sideMat };
}

export function createRearDeck() {
  const group = new THREE.Group();
  group.name = 'rear-deck';
  const deckMat = std('#7b5b3d', { roughness: 0.78, metalness: 0.05 });
  const darkSteel = std('#25303b', { roughness: 0.55, metalness: 0.55 });
  const celeste = std('#58b7e8', { roughness: 0.5, metalness: 0.2 });
  const cream = std('#f4ecd9', { roughness: 0.6 });
  const len = ROOF_START_X;
  // floor top exactly at ROOF_Y
  group.add(boxMesh(len, 0.16, 2.86, deckMat, { x: len / 2, y: ROOF_Y - 0.08 }));
  group.add(boxMesh(len, 0.24, 2.5, darkSteel, { x: len / 2, y: ROOF_Y - 0.26, cast: false }));
  // planks
  for (let i = 0; i < 6; i++) {
    group.add(boxMesh(0.05, 0.02, 2.8, std('#5d422b', { roughness: 0.85 }), { x: 0.7 + i * 1.3, y: ROOF_Y + 0.005, cast: false }));
  }
  const rail = (z) => {
    const g = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.02, 8);
    for (const x of [0.25, 2.1, 4.0, 5.9, 7.75]) {
      g.add(mesh(postGeo, celeste, { x, y: ROOF_Y + 0.51, z }));
    }
    g.add(mesh(new THREE.BoxGeometry(7.7, 0.075, 0.075), cream, { x: 4.0, y: ROOF_Y + 1.03, z }));
    g.add(mesh(new THREE.BoxGeometry(7.7, 0.045, 0.045), celeste, { x: 4.0, y: ROOF_Y + 0.55, z }));
    return g;
  };
  group.add(rail(1.39));
  group.add(rail(-1.39));
  // rear rail
  const rear = new THREE.Group();
  for (const z of [-1.39, -0.47, 0.47, 1.39]) rear.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.02, 8), celeste, { x: ROOF_START_X - 0.05, y: ROOF_Y + 0.51, z }));
  rear.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 2.86), cream, { x: ROOF_START_X - 0.05, y: ROOF_Y + 1.03 }));
  group.add(rear);
  // tail lamps
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff2b1f', emissiveIntensity: 2.2, roughness: 0.4 });
  for (const z of [-1.25, 1.25]) {
    group.add(mesh(new THREE.SphereGeometry(0.11, 12, 8), lampMat, { x: ROOF_START_X - 0.1, y: ROOF_Y + 0.42, z, cast: false }));
    const gs = glowSprite('#ff5a45', 1.4, 0.55);
    gs.position.set(ROOF_START_X - 0.1, ROOF_Y + 0.42, z);
    group.add(gs);
  }
  // rear plaque
  const plaqueMat = std('#13315c', { roughness: 0.6 });
  group.add(boxMesh(0.1, 0.55, 1.5, plaqueMat, { x: ROOF_START_X - 0.1, y: ROOF_Y - 0.2, z: 0, cast: false }));
  return { group, deckMat };
}

export function createLocomotive({ textures, number = '305', nightEmissives = [] }) {
  const group = new THREE.Group();
  group.name = 'locomotive';
  const L = 18.5;
  const W = 2.86;
  const sideMat = new THREE.MeshStandardMaterial({
    map: textures.map,
    emissiveMap: textures.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.15,
    roughness: 0.46,
    metalness: 0.3,
  });
  nightEmissives.push({ mat: sideMat, max: 1.45, min: 0.12 });
  const blue = std('#183b69', { roughness: 0.48, metalness: 0.32 });
  const roofMat = std('#93a2af', { roughness: 0.5, metalness: 0.45 });
  const dark = std('#1d2833', { roughness: 0.6, metalness: 0.4 });
  const steel = std('#8e9ba6', { roughness: 0.35, metalness: 0.82 });
  const yellow = std('#ffcb45', { roughness: 0.52, metalness: 0.2, emissive: '#5a3a05', emissiveIntensity: 0.15 });

  // body 1.0..4.15
  group.add(mesh(new THREE.BoxGeometry(L, 3.15, W), [blue, blue, roofMat, dark, sideMat, sideMat], { y: 2.575 }));
  group.add(boxMesh(L - 0.15, 0.18, W + 0.04, roofMat, { y: 4.24 }));
  // cab roof cap
  group.add(mesh(new RoundedBoxGeometry(4.4, 0.34, W + 0.05, 3, 0.1), blue, { x: -5.9, y: 4.48 }));
  // radiator / dynamic brake blister
  group.add(mesh(new RoundedBoxGeometry(4.6, 0.3, 2.1, 2, 0.08), std('#234b7e', { roughness: 0.5, metalness: 0.32 }), { x: 2.2, y: 4.46 }));
  // exhaust stack & horn
  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.45, 12), dark, { x: -1.6, y: 4.72 }));
  group.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), std('#b23a2c', { roughness: 0.5, metalness: 0.4 }), { x: -1.6, y: 4.97, cast: false }));
  const hornMat = std('#e6c15a', { roughness: 0.3, metalness: 0.85 });
  for (const dz of [-0.18, 0.12]) group.add(mesh(new THREE.CylinderGeometry(0.035, 0.09, 0.62, 8), hornMat, { x: -6.7, y: 4.82, z: dz, rz: Math.PI / 2, ry: 0.25 }));

  // yellow nose block with hazard bumper + headlights
  const nose = mesh(new RoundedBoxGeometry(0.75, 2.3, W + 0.02, 3, 0.14), yellow, { x: -L / 2 + 0.08, y: 2.1 });
  group.add(nose);
  group.add(mesh(new THREE.BoxGeometry(0.55, 0.42, W + 0.2), std('#1c2229', { roughness: 0.7 }), { x: -L / 2 - 0.02, y: 0.72 }));
  // hazard stripes on pilot
  for (let i = -2; i <= 2; i++) {
    group.add(mesh(new THREE.BoxGeometry(0.5, 0.34, 0.16), i % 2 === 0 ? yellow : std('#1b1e24', { roughness: 0.7 }), { x: -L / 2 - 0.06, y: 0.72, z: i * 0.55 + 0.14, rz: 0.5, cast: false }));
  }
  // headlights & number board
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff4c8', emissive: '#ffe29a', emissiveIntensity: 2.6, roughness: 0.3 });
  for (const dz of [-0.82, 0.82]) {
    group.add(mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 12), dark, { x: -L / 2 - 0.26, y: 3.12, z: dz, rz: Math.PI / 2 }));
    group.add(mesh(new THREE.SphereGeometry(0.13, 12, 8), lampMat, { x: -L / 2 - 0.33, y: 3.12, z: dz, cast: false }));
    const s = glowSprite('#ffe7a8', 2.0, 0.75);
    s.position.set(-L / 2 - 0.4, 3.12, dz);
    group.add(s);
  }
  // red markers
  const marker = new THREE.MeshStandardMaterial({ color: '#ff4a3d', emissive: '#ff2b1f', emissiveIntensity: 2.0, roughness: 0.4 });
  for (const dz of [-0.95, 0.95]) group.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), marker, { x: -L / 2 - 0.28, y: 2.52, z: dz, cast: false }));

  // fuel tank & air reservoirs
  const tank = mesh(new THREE.CylinderGeometry(0.62, 0.62, 3.2, 16), std('#28333d', { roughness: 0.55, metalness: 0.55 }), { x: 0.4, y: 0.72, rz: Math.PI / 2 });
  group.add(tank);
  for (const dz of [-0.95, 0.95]) group.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 2.6, 12), dark, { x: 2.6, y: 0.58, z: dz, rz: Math.PI / 2 }));

  // handrails
  for (const z of [W / 2 + 0.08, -W / 2 - 0.08]) {
    group.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, L - 1.2, 6), steel, { x: 0, y: 3.8, z, rz: Math.PI / 2, cast: false }));
    group.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, L - 1.2, 6), steel, { x: 0, y: 1.55, z, rz: Math.PI / 2, cast: false }));
    for (let i = 0; i < 6; i++) group.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.25, 6), steel, { x: -L / 2 + 1 + i * 3.2, y: 2.67, z, cast: false }));
  }
  // side grille boxes for depth
  for (const gx of [-3.2, 0.0, 3.1, 6.1]) {
    group.add(mesh(new THREE.BoxGeometry(1.6, 0.95, 0.07), std('#0f2542', { roughness: 0.6, metalness: 0.35 }), { x: gx, y: 2.55, z: W / 2 + 0.02, cast: false }));
  }

  // wheels (two three-axle bogies, camera side only)
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.22, 16);
  wheelGeo.rotateX(Math.PI / 2);
  const wheelMat = std('#3d4852', { roughness: 0.36, metalness: 0.8 });
  const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.245, 10);
  hubGeo.rotateX(Math.PI / 2);
  for (const bx of [-6.0, 6.0]) {
    group.add(boxMesh(5.0, 0.34, 2.1, dark, { x: bx, y: 0.6 }));
    for (const wx of [-1.7, 0, 1.7]) {
      const wheel = new THREE.Group();
      wheel.position.set(bx + wx, 0.72, 1.03);
      wheel.add(mesh(wheelGeo, wheelMat, { cast: false }));
      wheel.add(mesh(hubGeo, blue, { z: 0.012, cast: false }));
      group.add(wheel);
      wheels.push(wheel);
    }
  }
  return { group, wheels, sideMat };
}

// ================================================================== gantry
export function createGantry(g, assets) {
  const group = new THREE.Group();
  group.position.x = g.x ?? 0;
  const steel = assets.mats.gantrySteel;
  const hazard = assets.mats.hazard;
  const dark = assets.mats.dark;
  const w = g.halfW * 2;
  const beamY = g.bottom + 0.34;
  // beam
  group.add(mesh(new THREE.BoxGeometry(w, 0.66, 4.5), [steel, steel, steel, steel, hazard, hazard], { y: beamY, z: 0.05 }));
  group.add(boxMesh(w + 0.1, 0.08, 4.58, steel, { y: g.bottom, z: 0.05 }));
  group.add(boxMesh(w + 0.1, 0.08, 4.58, steel, { y: g.bottom + 0.68, z: 0.05 }));
  // posts
  for (const z of [-2.15, 2.15]) {
    group.add(boxMesh(0.24, g.bottom + 0.72, 0.24, steel, { y: (g.bottom + 0.72) / 2, z }));
    group.add(boxMesh(0.45, 0.35, 0.45, dark, { y: 0.17, z }));
    group.add(boxMesh(0.3, 1.1, 0.3, hazard, { y: 1.2, z, cast: false }));
    // diagonal brace
    group.add(boxMesh(0.12, 1.25, 0.12, steel, { x: 0, y: g.bottom - 0.42, z: z + (z > 0 ? -0.5 : 0.5), rz: 0.72 }));
  }
  // warning sign above the beam
  const sign = mesh(new THREE.PlaneGeometry(2.85, 0.89), assets.mats.gantrySign, { y: g.bottom + 1.22, z: 0.95, cast: false });
  group.add(sign);
  group.add(boxMesh(2.98, 1.0, 0.09, dark, { y: g.bottom + 1.22, z: 0.88, cast: false }));
  // amber beacons
  for (const x of [-w / 2 + 0.16, w / 2 - 0.16]) {
    group.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), assets.mats.beacon, { x, y: g.bottom + 0.8, z: 2.05, cast: false }));
    const s = glowSprite('#ffb13b', 1.5, 0.7);
    s.position.set(x, g.bottom + 0.8, 2.12);
    group.add(s);
  }
  return { group, beacons: [] };
}

export function createHatchSign(assets, x) {
  const group = new THREE.Group();
  group.position.set(x, ROOF_Y, 0);
  const cream = assets.mats.cream;
  const navy = assets.mats.navy;
  // open hatch with a yellow rim
  group.add(boxMesh(1.9, 0.07, 1.55, assets.mats.dark, { y: 0.01 }));
  for (const [w, d, dx, dz] of [
    [2.1, 0.12, 0, 0.78],
    [2.1, 0.12, 0, -0.78],
    [0.12, 1.65, 1.02, 0],
    [0.12, 1.65, -1.02, 0],
  ]) {
    group.add(boxMesh(w, 0.13, d, assets.mats.yellow, { x: dx, y: 0.05, z: dz }));
  }
  // open lid & ladder handle
  group.add(boxMesh(1.7, 0.08, 1.35, navy, { x: 1.05, y: 0.42, z: 0, rz: 0.95 }));
  // sign posts
  for (const dz of [-0.9, 0.9]) group.add(boxMesh(0.08, 1.55, 0.08, navy, { x: -1.25, y: 0.77, z: dz }));
  const sign = mesh(new THREE.PlaneGeometry(2.3, 0.86), assets.mats.hatchSign, { x: -1.25, y: 1.62, z: 0.06, cast: false });
  group.add(sign);
  group.add(boxMesh(2.38, 0.95, 0.08, navy, { x: -1.25, y: 1.62, z: -0.02, cast: false }));
  // glowing marker inside hatch
  const glow = glowSprite('#ffcf5a', 2.2, 0.45);
  glow.position.set(0, 0.25, 0);
  group.add(glow);
  void cream;
  return group;
}

// ================================================================== pickups
export function createPickupAssets() {
  const breadMat = std('#d9a45b', { roughness: 0.7, metalness: 0.02, emissive: '#744516', emissiveIntensity: 0.28 });
  const crustMat = std('#b97531', { roughness: 0.78, metalness: 0.02, emissive: '#5e3410', emissiveIntensity: 0.24 });
  const sausageMat = std('#8f2f1d', { roughness: 0.48, metalness: 0.06, emissive: '#481008', emissiveIntensity: 0.42 });
  const charMat = std('#34140d', { roughness: 0.72, metalness: 0.02 });
  const sauceMat = std('#6fa83a', { roughness: 0.52, metalness: 0.02, emissive: '#2c4a12', emissiveIntensity: 0.36 });
  const breadBottom = new RoundedBoxGeometry(0.78, 0.15, 0.36, 3, 0.07);
  const breadTop = new RoundedBoxGeometry(0.78, 0.16, 0.36, 3, 0.075);
  const sausage = new THREE.CapsuleGeometry(0.095, 0.62, 6, 14);
  const charMark = new THREE.BoxGeometry(0.025, 0.03, 0.19);
  const sauce = new THREE.SphereGeometry(0.055, 8, 6);
  const score = new THREE.BoxGeometry(0.065, 0.025, 0.26);
  const gourdMat = std('#8a4a2b', { roughness: 0.55, metalness: 0.05, emissive: '#3a1a08', emissiveIntensity: 0.25 });
  const silver = std('#d8e0e6', { roughness: 0.25, metalness: 0.9 });
  const yerba = std('#6f9340', { roughness: 0.85, emissive: '#293d10', emissiveIntensity: 0.2 });
  const glowMats = {
    choripan: new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb85c', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    mate: new THREE.SpriteMaterial({ map: glowTexture(), color: '#7fe4ff', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
  return { breadBottom, breadTop, sausage, charMark, sauce, score, breadMat, crustMat, sausageMat, charMat, sauceMat, gourdMat, silver, yerba, glowMats };
}

export function createChoripan(assets, pickupAssets) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.z = -0.1;
  // crusty roll split around a grilled chorizo with chimichurri
  body.add(mesh(pickupAssets.breadBottom, pickupAssets.breadMat, { y: -0.14 }));
  body.add(mesh(pickupAssets.sausage, pickupAssets.sausageMat, { y: -0.005, rz: Math.PI / 2 }));
  for (const dx of [-0.22, 0, 0.22]) {
    body.add(mesh(pickupAssets.charMark, pickupAssets.charMat, { x: dx, y: 0.085, z: 0, cast: false }));
  }
  body.add(mesh(pickupAssets.breadTop, pickupAssets.breadMat, { y: 0.16, z: -0.01, rz: -0.03 }));
  for (const [dx, dz] of [
    [-0.19, 0.13],
    [-0.04, 0.1],
    [0.13, 0.135],
    [0.25, 0.08],
  ]) {
    body.add(mesh(pickupAssets.sauce, pickupAssets.sauceMat, { x: dx, y: 0.025, z: dz, sx: 1.15, sy: 0.72, cast: false }));
  }
  for (const dx of [-0.21, 0.02, 0.23]) {
    body.add(mesh(pickupAssets.score, pickupAssets.crustMat, { x: dx, y: 0.245, z: 0, ry: 0.55 * (dx > 0 ? -1 : 1), cast: false }));
  }
  group.add(body);
  const glow = new THREE.Sprite(pickupAssets.glowMats.choripan);
  glow.scale.setScalar(1.8);
  glow.position.z = -0.12;
  group.add(glow);
  group.userData.body = body;
  group.userData.glow = glow;
  return group;
}

export function createMate(assets, pickupAssets) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.add(mesh(new THREE.SphereGeometry(0.235, 16, 12), pickupAssets.gourdMat, { sy: 0.95 }));
  body.add(mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.06, 16), pickupAssets.gourdMat, { y: 0.19 }));
  body.add(mesh(new THREE.TorusGeometry(0.155, 0.035, 8, 18), pickupAssets.silver, { y: 0.225, rx: Math.PI / 2, cast: false }));
  body.add(mesh(new THREE.SphereGeometry(0.14, 12, 8), pickupAssets.yerba, { y: 0.235, sy: 0.38, cast: false }));
  // bombilla
  const straw = new THREE.Group();
  straw.add(mesh(new THREE.CylinderGeometry(0.023, 0.028, 0.42, 8), pickupAssets.silver, { y: 0.21 }));
  straw.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), pickupAssets.silver, { y: 0.44 }));
  straw.position.set(0.04, 0.2, 0);
  straw.rotation.z = -0.42;
  body.add(straw);
  group.add(body);
  body.scale.setScalar(1.08);
  const glow = new THREE.Sprite(pickupAssets.glowMats.mate);
  glow.scale.setScalar(1.95);
  glow.position.z = -0.12;
  group.add(glow);
  group.userData.body = body;
  group.userData.glow = glow;
  return group;
}

export function createKey(assets) {
  const group = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#ffd35c', metalness: 0.85, roughness: 0.24, emissive: '#c88916', emissiveIntensity: 0.85 });
  const bow = mesh(new THREE.TorusGeometry(0.25, 0.075, 10, 22), gold, { x: -0.26 });
  const shaft = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.72, 10), gold, { x: 0.2, rz: Math.PI / 2 });
  const tooth1 = mesh(new THREE.BoxGeometry(0.12, 0.22, 0.1), gold, { x: 0.46, y: -0.13 });
  const tooth2 = mesh(new THREE.BoxGeometry(0.12, 0.16, 0.1), gold, { x: 0.32, y: -0.1 });
  group.add(bow, shaft, tooth1, tooth2);
  const glow = glowSprite('#ffd35c', 2.6, 0.7);
  glow.position.z = -0.15;
  group.add(glow);
  group.scale.setScalar(1.15);
  return group;
}

// ================================================================== hazards / enemies
export function createBolt(assets) {
  const group = new THREE.Group();
  const steel = std('#7d8a94', { roughness: 0.3, metalness: 0.85 });
  const dark = std('#303941', { roughness: 0.4, metalness: 0.75 });
  const band = std('#ffcf4a', { roughness: 0.45, metalness: 0.3, emissive: '#5a3c05', emissiveIntensity: 0.2 });
  const faceGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.32, 6);
  faceGeo.rotateX(Math.PI / 2);
  group.add(mesh(faceGeo, steel));
  const shaftGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.62, 14);
  shaftGeo.rotateX(Math.PI / 2);
  group.add(mesh(shaftGeo, dark, { z: -0.42 }));
  for (let i = 0; i < 4; i++) {
    group.add(mesh(new THREE.TorusGeometry(0.315, 0.05, 6, 14), steel, { z: -0.2 - i * 0.16, cast: false }));
  }
  group.add(mesh(new THREE.TorusGeometry(0.19, 0.055, 8, 16), dark, { z: 0.165, cast: false }));
  group.add(mesh(new THREE.TorusGeometry(0.325, 0.06, 8, 16), band, { z: -0.12, cast: false }));
  return group;
}

export function createNut(assets) {
  const group = new THREE.Group();
  const steel = assets.mats.nutSteel;
  const geo = new THREE.CylinderGeometry(0.27, 0.27, 0.14, 6);
  geo.rotateX(Math.PI / 2);
  group.add(mesh(geo, steel));
  const hole = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.15, 12), assets.mats.nutHole, { z: 0.005, cast: false });
  hole.rotation.x = Math.PI / 2;
  group.add(hole);
  const glow = glowSprite('#ff8a3c', 1.25, 0.5);
  glow.position.z = -0.12;
  group.add(glow);
  group.userData.glow = glow;
  return group;
}

export function createGhost(assets) {
  const group = new THREE.Group();
  const red = new THREE.MeshBasicMaterial({ color: '#ff4b3c', transparent: true, opacity: 0.74, depthWrite: false });
  const inner = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.8, depthWrite: false });
  const halo = new THREE.MeshBasicMaterial({ color: '#ff5a45', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
  const dark = new THREE.MeshBasicMaterial({ color: '#1a0b12' });
  const white = new THREE.MeshBasicMaterial({ color: '#fff4da' });

  const body = new THREE.Group();
  body.add(mesh(new THREE.SphereGeometry(0.48, 18, 14), red, { sy: 1.12, sz: 0.72, cast: false }));
  body.add(mesh(new THREE.ConeGeometry(0.41, 0.86, 14), red, { y: -0.62, rz: Math.PI, cast: false }));
  // wavy hem
  for (const [x, y, s] of [
    [-0.24, -0.95, 0.22],
    [0.02, -1.06, 0.26],
    [0.27, -0.92, 0.2],
  ]) {
    body.add(mesh(new THREE.SphereGeometry(s, 12, 8), red, { x, y, cast: false }));
  }
  // arms
  body.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), red, { x: -0.5, y: -0.05, sx: 1.25, sy: 0.8, cast: false }));
  body.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), red, { x: 0.5, y: -0.05, sx: 1.25, sy: 0.8, cast: false }));
  // glowing core
  body.add(mesh(new THREE.SphereGeometry(0.22, 12, 10), inner, { y: 0.05, z: -0.05, sy: 1.2, cast: false }));
  // face on camera side (+Z)
  for (const ex of [-0.17, 0.17]) {
    body.add(mesh(new THREE.SphereGeometry(0.105, 12, 10), dark, { x: ex, y: 0.12, z: 0.33, sz: 0.35, cast: false }));
    body.add(mesh(new THREE.SphereGeometry(0.036, 8, 6), white, { x: ex - 0.03, y: 0.15, z: 0.375, cast: false }));
  }
  body.add(mesh(new THREE.SphereGeometry(0.085, 10, 8), dark, { y: -0.17, z: 0.35, sy: 1.35, sz: 0.3, cast: false }));
  group.add(body);
  const shell = mesh(new THREE.SphereGeometry(0.82, 18, 12), halo, { cast: false });
  shell.scale.set(1.05, 1.2, 0.8);
  group.add(shell);
  const s = glowSprite('#ff5b48', 3.5, 0.55);
  s.position.z = -0.35;
  group.add(s);
  group.userData = { body, shell, glow: s };
  return group;
}

// ================================================================== bird
export function createChimango(assets, { scale = 1 } = {}) {
  const group = new THREE.Group();
  const brown = assets.mats.birdBrown;
  const dark = assets.mats.birdDark;
  const cream = assets.mats.cream;
  const beak = assets.mats.yellow;
  const eyeW = new THREE.MeshBasicMaterial({ color: '#fff8e8' });
  const eyeB = new THREE.MeshBasicMaterial({ color: '#15110e' });

  const bodyGroup = new THREE.Group();
  bodyGroup.add(mesh(new THREE.SphereGeometry(0.27, 12, 10), brown, { sx: 1.65, sy: 0.85, sz: 0.85 }));
  bodyGroup.add(mesh(new THREE.SphereGeometry(0.21, 10, 8), cream, { x: 0.16, y: -0.06, sx: 1.2, sy: 0.85, cast: false }));
  bodyGroup.add(mesh(new THREE.SphereGeometry(0.19, 12, 10), brown, { x: 0.4, y: 0.12 }));
  const beakGeo = new THREE.ConeGeometry(0.085, 0.25, 5);
  bodyGroup.add(mesh(beakGeo, beak, { x: 0.64, y: 0.085, rz: -Math.PI / 2, cast: false }));
  for (const ez of [-0.13, 0.13]) {
    bodyGroup.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeW, { x: 0.5, y: 0.19, z: ez, cast: false }));
    bodyGroup.add(mesh(new THREE.SphereGeometry(0.024, 8, 6), eyeB, { x: 0.53, y: 0.195, z: ez * 1.12, cast: false }));
  }
  // tail
  bodyGroup.add(mesh(new THREE.BoxGeometry(0.46, 0.05, 0.34), dark, { x: -0.58, y: 0.04, rz: 0.12 }));
  bodyGroup.add(mesh(new THREE.BoxGeometry(0.36, 0.045, 0.24), brown, { x: -0.72, y: 0.08, rz: 0.2, cast: false }));
  // legs
  for (const lz of [-0.08, 0.08]) {
    bodyGroup.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 5), beak, { x: 0.06, y: -0.27, z: lz, rz: 0.35, cast: false }));
  }
  group.add(bodyGroup);

  const wingGeo = new THREE.BoxGeometry(0.58, 0.05, 0.62);
  const wingTipGeo = new THREE.BoxGeometry(0.4, 0.045, 0.42);
  const wingL = new THREE.Group();
  wingL.position.set(0.05, 0.14, 0.18);
  wingL.add(mesh(wingGeo, dark, { z: 0.27 }));
  wingL.add(mesh(wingTipGeo, brown, { x: -0.08, z: 0.68 }));
  group.add(wingL);
  const wingR = new THREE.Group();
  wingR.position.set(0.05, 0.14, -0.18);
  wingR.add(mesh(wingGeo, dark, { z: -0.27 }));
  wingR.add(mesh(wingTipGeo, brown, { x: -0.08, z: -0.68 }));
  group.add(wingR);
  group.userData = { wings: [wingL, wingR], bodyGroup };
  group.scale.setScalar(scale);
  return group;
}

export function poseChimango(bird, flap, { glide = 0 } = {}) {
  const [wl, wr] = bird.userData.wings;
  const amp = glide ? 0.25 : 0.72;
  const a = Math.sin(flap) * amp + (glide ? 0.12 : 0);
  wl.rotation.x = -a;
  wr.rotation.x = a;
}

// ================================================================== cart
export function createCart(assets) {
  const group = new THREE.Group();
  const steel = std('#c6d0d8', { roughness: 0.38, metalness: 0.62 });
  const dark = std('#2b3642', { roughness: 0.55, metalness: 0.5 });
  const wood = std('#9a6a3f', { roughness: 0.72 });
  const red = std('#c22f3a', { roughness: 0.55 });
  const gold = assets.mats.yellow;
  group.add(mesh(new RoundedBoxGeometry(1.16, 0.56, 0.86, 3, 0.08), steel, { y: 0.42 }));
  group.add(mesh(new RoundedBoxGeometry(1.3, 0.07, 0.96, 2, 0.03), wood, { y: 0.745 }));
  group.add(boxMesh(1.18, 0.08, 0.88, red, { y: 0.3, cast: false }));
  group.add(boxMesh(1.2, 0.05, 0.9, gold, { y: 0.695, cast: false }));
  // handle
  const rail = new THREE.Group();
  rail.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.76, 8), steel, { y: 0.98, rx: Math.PI / 2 }));
  for (const z of [-0.36, 0.36]) rail.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), steel, { x: -0.52, y: 0.77, z }));
  group.add(rail);
  for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) {
    const wg = new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12);
    wg.rotateX(Math.PI / 2);
    group.add(mesh(wg, dark, { x, y: 0.105, z, cast: false }));
  }
  // little tray of choripanes on top
  const tray = mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.035, 12), gold, { y: 0.8, x: 0.12, cast: false });
  group.add(tray);
  for (const [dx, dz] of [
    [-0.1, 0.02],
    [0.04, -0.04],
    [0.16, 0.05],
  ]) {
    const choripan = assets.pickupAssets ? createChoripan(assets, assets.pickupAssets) : null;
    if (choripan) {
      choripan.scale.setScalar(0.36);
      choripan.position.set(0.12 + dx, 0.9, dz);
      choripan.userData.glow.visible = false;
      group.add(choripan);
    }
  }
  return group;
}

// ================================================================== straps
export function createStrap(strap, assets) {
  const group = new THREE.Group();
  group.position.x = strap.x;
  const brass = std('#e9c97d', { roughness: 0.35, metalness: 0.72 });
  const leather = std('#3a2a24', { roughness: 0.72, metalness: 0.05 });
  const ringMat = assets.mats.strapRing;
  // webbing from the bar down to the ring
  group.add(boxMesh(0.085, 0.56, 0.045, leather, { y: STRAP_BAR_Y - 0.3, z: 0.04, cast: false }));
  group.add(boxMesh(0.13, 0.07, 0.075, brass, { y: STRAP_BAR_Y - 0.05, z: 0.04, cast: false }));
  // ring
  const ring = mesh(new THREE.TorusGeometry(0.22, 0.05, 9, 22), ringMat, { y: STRAP_BAR_Y - 0.78, z: 0.06, cast: true });
  group.add(ring);
  group.userData = { ring, ringMat: ringMat.clone(), glow: null };
  group.userData.ring.material = group.userData.ringMat;
  void ringMat;
  return group;
}

// ================================================================== characters
export function createCharacterAssets(pickupAssets = null) {
  const geos = {
    leg: new THREE.CapsuleGeometry(0.11, 0.31, 4, 8),
    boot: new RoundedBoxGeometry(0.34, 0.17, 0.25, 3, 0.07),
    torso: new RoundedBoxGeometry(0.36, 0.52, 0.6, 4, 0.14),
    arm: new THREE.CapsuleGeometry(0.095, 0.24, 4, 8),
    hand: new THREE.SphereGeometry(0.098, 10, 8),
    head: new THREE.SphereGeometry(0.27, 18, 14),
    nose: new THREE.SphereGeometry(0.068, 10, 8),
    ear: new THREE.SphereGeometry(0.06, 8, 6),
    eyeW: new THREE.SphereGeometry(0.066, 10, 8),
    eyeB: new THREE.SphereGeometry(0.035, 8, 6),
    button: new THREE.SphereGeometry(0.028, 8, 6),
    bridge: new RoundedBoxGeometry(0.12, 0.05, 0.2, 2, 0.025),
  };
  const gold = std('#ffd15c', { roughness: 0.28, metalness: 0.82, emissive: '#8a5a10', emissiveIntensity: 0.3 });
  const heroMats = {
    jacket: std('#1c3d70', { roughness: 0.62 }),
    pants: std('#17223a', { roughness: 0.68 }),
    shoe: std('#121419', { roughness: 0.45, metalness: 0.15 }),
    skin: std('#e4a271', { roughness: 0.7 }),
    skinNose: std('#d78f5e', { roughness: 0.7 }),
    hair: std('#3a2617', { roughness: 0.8 }),
    cap: std('#14325e', { roughness: 0.55 }),
    capTop: std('#0f274b', { roughness: 0.55 }),
    visor: std('#0b1c35', { roughness: 0.35, metalness: 0.3 }),
    gold,
    celeste: std('#58b7e8', { roughness: 0.55 }),
    white: std('#f8f3e6', { roughness: 0.5 }),
    eyeW: new THREE.MeshBasicMaterial({ color: '#fff8ea' }),
    eyeB: new THREE.MeshBasicMaterial({ color: '#16110d' }),
    dark: std('#141318', { roughness: 0.6 }),
  };
  const rojoMats = {
    jacket: std('#d72b31', { roughness: 0.55, emissive: '#4a0707', emissiveIntensity: 0.2 }),
    pants: std('#281a2e', { roughness: 0.68 }),
    shoe: std('#131116', { roughness: 0.42, metalness: 0.2 }),
    skin: std('#efc19d', { roughness: 0.7 }),
    skinNose: std('#dfa984', { roughness: 0.7 }),
    hair: std('#ff4a24', { roughness: 0.45, emissive: '#8a1a05', emissiveIntensity: 0.45 }),
    hairBase: std('#c0241c', { roughness: 0.55, emissive: '#510a05', emissiveIntensity: 0.3 }),
    glasses: std('#0c0e14', { roughness: 0.18, metalness: 0.5 }),
    lens: std('#142a4a', { roughness: 0.12, metalness: 0.6, emissive: '#2a6aa0', emissiveIntensity: 0.25 }),
    gold,
    white: std('#f4ead8', { roughness: 0.55 }),
    eyeW: new THREE.MeshBasicMaterial({ color: '#fff8ea' }),
    eyeB: new THREE.MeshBasicMaterial({ color: '#16110d' }),
    dark: std('#161217', { roughness: 0.55 }),
  };
  return { geos, heroMats, rojoMats, pickupAssets };
}

function makeCharacterRig(kind, assets) {
  const isHero = kind === 'hero';
  const m = isHero ? assets.heroMats : assets.rojoMats;
  const g = assets.geos;
  const root = new THREE.Group();
  root.name = kind;
  const body = new THREE.Group();
  body.position.y = 0.55;
  root.add(body);

  const makeLeg = (z) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0, z);
    leg.add(mesh(g.leg, m.pants, { y: -0.265 }));
    leg.add(mesh(g.boot, m.shoe, { x: 0.07, y: -0.48 }));
    body.add(leg);
    return leg;
  };
  const legL = makeLeg(0.14);
  const legR = makeLeg(-0.14);

  const upper = new THREE.Group();
  body.add(upper);
  upper.add(mesh(g.torso, m.jacket, { y: 0.27 }));
  upper.add(mesh(new THREE.BoxGeometry(0.37, 0.075, 0.61), m.pants, { y: -0.012, cast: false }));
  if (isHero) {
    // celeste tie + brass buttons + badge on the camera-facing flank
    upper.add(mesh(new THREE.BoxGeometry(0.035, 0.3, 0.07), m.celeste, { x: 0.188, y: 0.3, z: 0.0, cast: false }));
    upper.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.11), m.white, { x: 0.192, y: 0.43, z: 0.0, cast: false }));
    for (const by of [0.17, 0.29, 0.41]) upper.add(mesh(g.button, m.gold, { x: 0.184, y: by, z: 0.11, cast: false }));
    // shoulder patch
    upper.add(mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.025, 12), m.gold, { x: 0.06, y: 0.43, z: 0.303, rx: Math.PI / 2, cast: false }));
    upper.add(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 10), m.cap, { x: 0.06, y: 0.43, z: 0.31, rx: Math.PI / 2, cast: false }));
  } else {
    // gold chain and red lapel
    for (let i = 0; i < 4; i++) upper.add(mesh(g.button, m.gold, { x: 0.06 + i * 0.05, y: 0.45 - i * 0.035, z: 0.304, cast: false }));
    upper.add(mesh(new THREE.BoxGeometry(0.035, 0.34, 0.08), m.gold, { x: 0.185, y: 0.32, z: 0.22, cast: false }));
  }

  const makeArm = (z) => {
    const arm = new THREE.Group();
    arm.position.set(0, 0.44, z);
    arm.add(mesh(g.arm, m.jacket, { y: -0.175 }));
    arm.add(mesh(g.hand, m.skin, { y: -0.385 }));
    upper.add(arm);
    return arm;
  };
  const armL = makeArm(0.32);
  const armR = makeArm(-0.32);

  const head = new THREE.Group();
  head.position.y = 0.72;
  upper.add(head);
  head.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 10), m.skin, { y: -0.2, cast: false }));
  head.add(mesh(g.head, m.skin, { cast: true }));
  for (const s of [1, -1]) {
    head.add(mesh(g.ear, m.skin, { x: -0.02, y: -0.02, z: 0.255 * s }));
    head.add(mesh(g.eyeW, m.eyeW, { x: 0.165, y: 0.055, z: 0.185 * s, sz: 0.62, cast: false }));
    head.add(mesh(g.eyeB, m.eyeB, { x: 0.198, y: 0.055, z: 0.22 * s, sz: 0.5, cast: false }));
  }
  head.add(mesh(g.nose, m.skinNose, { x: 0.275, y: -0.025, z: 0 }));

  if (isHero) {
    // hair, moustache, railway cap
    head.add(mesh(new THREE.SphereGeometry(0.262, 16, 12), m.hair, { x: -0.035, y: 0.035, z: 0, sx: 0.98, sy: 0.9, cast: false }));
    head.add(mesh(g.bridge, m.hair, { x: 0.24, y: -0.105, z: 0 }));
    for (const s of [1, -1]) {
      head.add(mesh(new THREE.BoxGeometry(0.08, 0.034, 0.13), m.hair, { x: 0.205, y: 0.132, z: 0.155 * s, rz: 0.12, cast: false }));
    }
    head.add(mesh(new THREE.CylinderGeometry(0.235, 0.27, 0.17, 18), m.cap, { y: 0.235 }));
    head.add(mesh(new THREE.CylinderGeometry(0.276, 0.26, 0.04, 18), m.capTop, { y: 0.332 }));
    head.add(mesh(new THREE.CylinderGeometry(0.272, 0.272, 0.035, 18), m.gold, { y: 0.158, cast: false }));
    head.add(mesh(new RoundedBoxGeometry(0.25, 0.045, 0.45, 2, 0.02), m.visor, { x: 0.235, y: 0.145, z: 0, rz: -0.12 }));
    // badges
    head.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), m.gold, { x: 0.07, y: 0.235, z: 0.26, sx: 0.5, cast: false }));
    head.add(mesh(new THREE.SphereGeometry(0.046, 10, 8), m.gold, { x: 0.195, y: 0.22, z: 0.165, sx: 0.5, cast: false }));
  } else {
    // the unmistakable red pompadour + sunglasses
    head.add(mesh(new THREE.SphereGeometry(0.265, 16, 12), m.hairBase, { x: -0.035, y: 0.03, z: 0, sx: 0.98, sy: 0.88, cast: false }));
    head.add(mesh(new THREE.SphereGeometry(0.21, 16, 12), m.hair, { x: 0.1, y: 0.31, z: 0, sx: 1.15, sy: 0.82, sz: 0.8 }));
    head.add(mesh(new THREE.SphereGeometry(0.155, 14, 10), m.hair, { x: 0.01, y: 0.42, z: 0, sx: 1.2, sy: 0.8, sz: 0.78 }));
    head.add(mesh(new THREE.SphereGeometry(0.17, 14, 10), m.hair, { x: -0.15, y: 0.24, z: 0, sx: 1, sy: 0.88, sz: 0.82 }));
    // sideburns
    for (const s of [1, -1]) {
      head.add(mesh(new THREE.BoxGeometry(0.08, 0.2, 0.05), m.hairBase, { x: 0.02, y: -0.02, z: 0.243 * s, cast: false }));
      head.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), m.lens, { x: 0.165, y: 0.06, z: 0.235 * s, rx: Math.PI / 2, cast: false }));
      head.add(mesh(new THREE.BoxGeometry(0.08, 0.034, 0.13), m.hairBase, { x: 0.205, y: 0.142, z: 0.155 * s, rz: -0.22, cast: false }));
    }
    head.add(mesh(new RoundedBoxGeometry(0.11, 0.1, 0.51, 2, 0.035), m.glasses, { x: 0.205, y: 0.06, z: 0 }));
    void m.eyeW;
    void m.eyeB;
  }

  // chimango that rides on the hero's shoulder once caught
  let shoulderBird = null;
  if (isHero && assets.pickupAssets) {
    shoulderBird = createChimango(assets, { scale: 0.42 });
    shoulderBird.position.set(-0.03, 0.56, 0.39);
    shoulderBird.visible = false;
    shouldersetup(shoulderBird);
    upper.add(shoulderBird);
  }

  root.scale.setScalar(CHAR_SCALE);
  root.userData = { kind, body, upper, head, armL, armR, legL, legR, shoulderBird, baseScale: CHAR_SCALE };
  return root;
}

function shouldersetup(bird) {
  // folded wings while perched
  const [wl, wr] = bird.userData.wings;
  wl.rotation.x = -1.15;
  wr.rotation.x = 1.15;
}

export function createHero(assets) {
  return makeCharacterRig('hero', assets);
}

export function createRojo(assets) {
  return makeCharacterRig('rojo', assets);
}

/** Pose a rig. mode: idle | run | jump | fall | duck | kick | hang | hangKick | windup | throw | flying | cheer. */
export function poseCharacter(rig, mode, t, opts = {}) {
  const u = rig.userData;
  const { body, upper, head, armL, armR, legL, legR } = u;
  body.position.y = 0.55;
  body.rotation.set(0, 0, 0);
  upper.rotation.set(0, 0, 0);
  head.rotation.set(0, 0, 0);
  armL.rotation.set(0, 0, 0);
  armR.rotation.set(0, 0, 0);
  legL.rotation.set(0, 0, 0);
  legR.rotation.set(0, 0, 0);

  switch (mode) {
    case 'run': {
      const ph = t * (opts.rate ?? 15);
      const s = Math.sin(ph);
      body.position.y = 0.55 + Math.abs(Math.cos(ph)) * 0.055;
      body.rotation.z = -0.08;
      legL.rotation.z = s * 0.92;
      legR.rotation.z = -s * 0.92;
      armL.rotation.z = -s * 0.88;
      armR.rotation.z = s * 0.88;
      armL.rotation.x = 0.08;
      armR.rotation.x = -0.08;
      upper.rotation.z = 0.04;
      head.rotation.z = 0.03 + s * 0.03;
      break;
    }
    case 'jump': {
      body.rotation.z = 0.06;
      legL.rotation.z = 0.55;
      legR.rotation.z = -0.35;
      armL.rotation.z = 2.25;
      armR.rotation.z = -2.25;
      armL.rotation.x = 0.2;
      armR.rotation.x = -0.2;
      head.rotation.z = 0.05;
      break;
    }
    case 'fall': {
      body.rotation.z = 0.09;
      legL.rotation.z = -0.22;
      legR.rotation.z = 0.38;
      armL.rotation.z = 1.95;
      armR.rotation.z = -1.95;
      armL.rotation.x = 0.25;
      armR.rotation.x = -0.25;
      break;
    }
    case 'duck': {
      body.position.y = 0.1;
      upper.rotation.z = 0.95;
      head.rotation.z = -0.52;
      legL.rotation.z = 1.32;
      legR.rotation.z = -1.26;
      armL.rotation.z = 1.15;
      armR.rotation.z = -0.45;
      armL.rotation.x = 0.25;
      armR.rotation.x = -0.25;
      break;
    }
    case 'kick': {
      body.rotation.z = -0.22;
      body.position.y = 0.56;
      upper.rotation.z = 0.08;
      legL.rotation.z = 1.85;
      legR.rotation.z = -0.28;
      armL.rotation.z = -1.0;
      armR.rotation.z = 1.45;
      armL.rotation.x = 0.2;
      head.rotation.z = 0.12;
      break;
    }
    case 'hang': {
      const sw = Math.sin(t * 2.6) * 0.06;
      body.position.y = 0.55;
      body.rotation.z = sw;
      legL.rotation.z = 0.28 + sw * 0.6;
      legR.rotation.z = -0.16 + sw * 0.6;
      armL.rotation.set(0.42, 0, Math.PI * 0.99);
      armR.rotation.set(-0.42, 0, Math.PI * 0.99);
      head.rotation.z = -0.05;
      break;
    }
    case 'hangKick': {
      // keep both hands on the strap while the kicking leg snaps forward
      body.position.y = 0.55;
      body.rotation.z = -0.18;
      legL.rotation.z = 1.78;
      legR.rotation.z = -0.24;
      armL.rotation.set(0.42, 0, Math.PI * 0.99);
      armR.rotation.set(-0.42, 0, Math.PI * 0.99);
      head.rotation.z = 0.1;
      break;
    }
    case 'windup': {
      body.rotation.z = -0.16;
      upper.rotation.z = -0.1;
      armL.rotation.z = -2.35;
      armL.rotation.x = 0.15;
      armR.rotation.z = 0.85;
      legL.rotation.z = -0.22;
      legR.rotation.z = 0.28;
      head.rotation.z = 0.08;
      break;
    }
    case 'throw': {
      body.rotation.z = 0.16;
      upper.rotation.z = 0.16;
      armL.rotation.z = 1.32;
      armL.rotation.x = 0.1;
      armR.rotation.z = -0.7;
      legL.rotation.z = 0.3;
      legR.rotation.z = -0.24;
      head.rotation.z = -0.06;
      break;
    }
    case 'flying': {
      body.rotation.z = 0.3;
      legL.rotation.z = 1.0;
      legR.rotation.z = -0.85;
      armL.rotation.z = 2.3;
      armR.rotation.z = -2.1;
      head.rotation.z = 0.2;
      break;
    }
    case 'cheer': {
      const b = Math.sin(t * 6) * 0.05;
      body.position.y = 0.55 + Math.abs(Math.sin(t * 5)) * 0.08;
      armL.rotation.z = 2.7 + b;
      armR.rotation.z = -2.7 - b;
      armL.rotation.x = 0.3;
      armR.rotation.x = -0.3;
      head.rotation.z = 0.04 * Math.sin(t * 3);
      break;
    }
    case 'idle':
    default: {
      const br = Math.sin(t * 2.2);
      body.position.y = 0.55 + br * 0.008;
      armL.rotation.z = -0.06 + br * 0.025;
      armR.rotation.z = 0.06 - br * 0.025;
      armL.rotation.x = 0.05;
      armR.rotation.x = -0.05;
      head.rotation.z = Math.sin(t * 1.05) * 0.035;
      break;
    }
  }
  if (u.shoulderBird) {
    u.shoulderBird.visible = Boolean(opts.hasBird);
    if (opts.hasBird) {
      const [wl, wr] = u.shoulderBird.userData.wings;
      wl.rotation.x = -1.15;
      wr.rotation.x = 1.15;
    }
  }
}

// ================================================================== locomotive cab + engine assets
export function createEngineCab(assets, level) {
  const group = new THREE.Group();
  group.name = 'engine-cab';
  const floorMat = std('#ffffff', { map: assets.tex.diamond, roughness: 0.42, metalness: 0.55 });
  const wallMat = std('#223746', { roughness: 0.58, metalness: 0.42 });
  const wallDark = std('#162631', { roughness: 0.6, metalness: 0.4 });
  const steel = std('#8d9ba6', { roughness: 0.34, metalness: 0.82 });
  const brass = std('#d9a94e', { roughness: 0.36, metalness: 0.8 });
  const red = std('#c92d37', { roughness: 0.5, metalness: 0.2, emissive: '#360507', emissiveIntensity: 0.25 });
  const hazard = assets.mats.hazard;
  const L = 21.6;
  const cx = -7.7;

  // floor
  group.add(boxMesh(L, 0.16, 4.05, floorMat, { x: cx, y: FLOOR_Y - 0.08, z: 0.35, receive: true }));
  // floor lip + hazard strip
  group.add(boxMesh(L, 0.22, 0.18, wallDark, { x: cx, y: FLOOR_Y - 0.19, z: 2.38 }));
  group.add(boxMesh(L - 0.5, 0.08, 0.12, hazard, { x: cx, y: FLOOR_Y - 0.04, z: 2.27, cast: false }));

  // back wall
  group.add(boxMesh(L, 4.0, 0.24, wallMat, { x: cx, y: FLOOR_Y + 2.0, z: -1.85 }));
  // top wall cap / roof lip
  group.add(boxMesh(L, 0.22, 0.42, wallDark, { x: cx, y: FLOOR_Y + 4.0, z: -1.75 }));
  // riveted ribs
  for (let i = 0; i < 8; i++) {
    const x = 2.3 - i * 2.8;
    group.add(boxMesh(0.18, 3.9, 0.12, wallDark, { x, y: FLOOR_Y + 2.0, z: -1.7, cast: false }));
    for (let k = 0; k < 7; k++) group.add(mesh(new THREE.SphereGeometry(0.045, 6, 4), steel, { x: x - 0.06, y: FLOOR_Y + 0.35 + k * 0.55, z: -1.62, cast: false }));
  }
  // gauge cluster
  group.add(mesh(new THREE.PlaneGeometry(3.5, 1.75), assets.mats.gauge, { x: -9.3, y: FLOOR_Y + 2.0, z: -1.66, cast: false }));
  group.add(boxMesh(3.72, 0.1, 0.12, brass, { x: -9.3, y: FLOOR_Y + 2.92, z: -1.62, cast: false }));
  group.add(boxMesh(3.72, 0.1, 0.12, brass, { x: -9.3, y: FLOOR_Y + 1.08, z: -1.62, cast: false }));

  // pipes along the wall
  const pipe = (y, z, mat, r = 0.075) => {
    group.add(mesh(new THREE.CylinderGeometry(r, r, L - 1.8, 10), mat, { x: cx, y, z, rz: Math.PI / 2, cast: false }));
    for (let i = 0; i < 7; i++) group.add(mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.04, 0.12, 10), steel, { x: 2.5 - i * 3.1, y, z, rz: Math.PI / 2, cast: false }));
  };
  pipe(FLOOR_Y + 3.62, -1.62, brass, 0.065);
  pipe(FLOOR_Y + 3.42, -1.64, red, 0.055);
  pipe(FLOOR_Y + 0.26, -1.6, steel, 0.09);

  // emergency brake pedestal
  const bx = level.engine.brakeX;
  group.add(boxMesh(0.85, 0.9, 0.85, wallDark, { x: bx, y: FLOOR_Y + 0.45, z: 0.12 }));
  group.add(boxMesh(0.93, 0.13, 0.93, hazard, { x: bx, y: FLOOR_Y + 0.06, z: 0.12 }));
  group.add(boxMesh(0.97, 0.1, 0.97, steel, { x: bx, y: FLOOR_Y + 0.9, z: 0.12 }));
  group.add(mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.22, 14), wallDark, { x: bx, y: FLOOR_Y + 1.02, z: 0.12 }));
  // lever arm (pivot group animated by world)
  const leverArm = new THREE.Group();
  leverArm.position.set(bx, FLOOR_Y + 1.05, 0.12);
  leverArm.add(mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.35, 10), steel, { y: 0.62 }));
  leverArm.add(mesh(new THREE.SphereGeometry(0.17, 14, 10), red, { y: 1.32 }));
  leverArm.add(mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 16), brass, { y: 1.15, rx: Math.PI / 2, cast: false }));
  leverArm.rotation.z = -0.34;
  group.add(leverArm);
  // sign beside the brake with a piped red frame
  group.add(mesh(new THREE.PlaneGeometry(1.25, 0.55), assets.mats.brakeSign, { x: bx, y: FLOOR_Y + 2.35, z: -1.72, cast: false }));

  // throttle console on the far wall
  group.add(boxMesh(3.2, 0.2, 0.9, wallDark, { x: -12.4, y: FLOOR_Y + 0.98, z: -1.18 }));
  group.add(boxMesh(3.2, 0.85, 0.62, wallDark, { x: -12.4, y: FLOOR_Y + 0.5, z: -1.32 }));
  group.add(boxMesh(3.12, 0.08, 0.86, steel, { x: -12.4, y: FLOOR_Y + 1.1, z: -1.18 }));
  const colors = [red, assets.mats.yellow, assets.mats.green, assets.mats.celeste];
  for (let i = 0; i < 5; i++) {
    group.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.09, 10), colors[i % colors.length], { x: -13.5 + i * 0.5, y: FLOOR_Y + 1.19, z: -1.05, cast: false }));
  }
  // throttle levers
  for (const dx of [-0.5, 0.45]) {
    const t = new THREE.Group();
    t.position.set(-12.0 + dx, FLOOR_Y + 1.13, -1.22);
    t.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.6, 8), steel, { y: 0.3 }));
    t.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), red, { y: 0.62 }));
    t.rotation.z = dx > 0 ? 0.35 : -0.25;
    group.add(t);
  }

  // ------------------------------------------------------------------ cab front + exterior nose
  // The front of the cab is a real bulkhead with a window, and the locomotive's nose wraps
  // around it on the outside so the finale shows the front of the locomotive instead of a dark wall.
  const frontX = -18.5;
  const frontZ = 0.25;
  const frontDepth = 4.2;
  group.add(boxMesh(0.24, 4.0, 4.05, wallDark, { x: frontX + 0.02, y: FLOOR_Y + 2.0, z: frontZ }));
  group.add(mesh(new THREE.PlaneGeometry(3.1, 1.55), assets.mats.windshield, { x: frontX + 0.152, y: FLOOR_Y + 2.25, z: frontZ, ry: Math.PI / 2, cast: false }));
  for (const fy of [FLOOR_Y + 3.09, FLOOR_Y + 1.41]) {
    group.add(boxMesh(0.06, 0.1, 3.32, steel, { x: frontX + 0.18, y: fy, z: frontZ, cast: false }));
  }
  for (const dz of [-1.58, 1.58]) {
    group.add(boxMesh(0.06, 1.68, 0.1, steel, { x: frontX + 0.18, y: FLOOR_Y + 2.25, z: frontZ + dz, cast: false }));
  }

  const locoBlue = std('#183b69', { roughness: 0.48, metalness: 0.32 });
  const locoRoof = std('#93a2af', { roughness: 0.5, metalness: 0.45 });
  const locoYellow = std('#ffcb45', { roughness: 0.52, metalness: 0.2, emissive: '#5a3a05', emissiveIntensity: 0.15 });
  const locoDark = std('#1d2833', { roughness: 0.6, metalness: 0.4 });
  const celesteStripe = std('#62c1ee', { roughness: 0.5, metalness: 0.25 });
  const creamStripe = std('#f7f2e6', { roughness: 0.5, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#10233f', roughness: 0.16, metalness: 0.55, emissive: '#1c3d6e', emissiveIntensity: 0.6 });
  const headlampMat = new THREE.MeshStandardMaterial({ color: '#fff4c8', emissive: '#ffe29a', emissiveIntensity: 1.45, roughness: 0.3 });
  const redMarkerMat = new THREE.MeshStandardMaterial({ color: '#ff4a3d', emissive: '#ff2b1f', emissiveIntensity: 2.0, roughness: 0.4 });

  const shellLen = 3.4;
  const shellCx = frontX - shellLen / 2;
  group.add(boxMesh(shellLen, 4.05, frontDepth, locoBlue, { x: shellCx, y: 3.375, z: frontZ }));
  group.add(mesh(new RoundedBoxGeometry(shellLen + 0.08, 0.28, frontDepth + 0.1, 3, 0.1), locoRoof, { x: shellCx, y: 5.47, z: frontZ }));
  group.add(boxMesh(shellLen + 0.45, 0.5, frontDepth - 0.15, locoDark, { x: shellCx - 0.2, y: 1.15, z: frontZ, cast: false }));

  // yellow nose block wrapped around the front face
  const noseX = -22.05;
  group.add(mesh(new RoundedBoxGeometry(0.72, 3.92, frontDepth + 0.04, 3, 0.18), locoYellow, { x: noseX, y: 3.31, z: frontZ }));
  group.add(boxMesh(2.15, 2.05, 0.05, locoYellow, { x: -20.93, y: 2.4, z: frontZ + frontDepth / 2 + 0.015, cast: false }));
  const sideZ = frontZ + frontDepth / 2 + 0.045;
  group.add(boxMesh(shellLen - 0.05, 0.16, 0.03, celesteStripe, { x: shellCx, y: 1.86, z: sideZ, cast: false }));
  group.add(boxMesh(shellLen - 0.05, 0.07, 0.03, creamStripe, { x: shellCx, y: 1.72, z: sideZ, cast: false }));
  group.add(boxMesh(shellLen - 0.05, 0.05, 0.03, locoYellow, { x: shellCx, y: 1.63, z: sideZ, cast: false }));

  // side cab window + hood grilles
  group.add(boxMesh(1.62, 1.26, 0.07, locoDark, { x: -20.22, y: 3.9, z: sideZ }));
  group.add(mesh(new THREE.PlaneGeometry(1.38, 1.02), glassMat, { x: -20.22, y: 3.9, z: sideZ + 0.038, cast: false }));
  group.add(boxMesh(0.05, 1.02, 0.05, locoDark, { x: -20.22, y: 3.9, z: sideZ + 0.05, cast: false }));
  for (const gx of [-19.58, -18.82]) {
    group.add(boxMesh(0.5, 0.62, 0.04, locoDark, { x: gx, y: 3.25, z: sideZ, cast: false }));
  }

  // front windshields facing the direction of travel (-x)
  const frontFaceX = noseX - 0.36;
  for (const dz of [-0.85, 0.85]) {
    const zc = frontZ + dz;
    group.add(mesh(new THREE.PlaneGeometry(1.3, 0.92), glassMat, { x: frontFaceX - 0.012, y: 4.15, z: zc, ry: -Math.PI / 2, cast: false }));
    group.add(boxMesh(0.09, 0.1, 1.48, locoDark, { x: frontFaceX, y: 4.15 + 0.51, z: zc, cast: false }));
    group.add(boxMesh(0.09, 0.1, 1.48, locoDark, { x: frontFaceX, y: 4.15 - 0.51, z: zc, cast: false }));
    group.add(boxMesh(0.09, 1.12, 0.1, locoDark, { x: frontFaceX, y: 4.15, z: zc - 0.69, cast: false }));
    group.add(boxMesh(0.09, 1.12, 0.1, locoDark, { x: frontFaceX, y: 4.15, z: zc + 0.69, cast: false }));
  }

  // illuminated number board on the front
  const numberMat = new THREE.MeshBasicMaterial({ map: makeLocoNumberTexture(String(305 + ((level.round ?? 1) - 1))) });
  group.add(boxMesh(0.12, 0.52, 1.16, locoDark, { x: frontFaceX, y: 4.98, z: frontZ, cast: false }));
  group.add(mesh(new THREE.PlaneGeometry(1.04, 0.44), numberMat, { x: frontFaceX - 0.066, y: 4.98, z: frontZ, ry: -Math.PI / 2, cast: false }));

  // headlights, red markers and front handrails
  for (const dz of [-1.42, 1.42]) {
    const hz = frontZ + dz;
    group.add(mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.16, 12), locoDark, { x: frontFaceX + 0.02, y: 3.15, z: hz, rz: Math.PI / 2 }));
    group.add(mesh(new THREE.SphereGeometry(0.13, 12, 8), headlampMat, { x: frontFaceX - 0.09, y: 3.15, z: hz, cast: false }));
    const s = glowSprite('#ffe7a8', 1.05, 0.38);
    s.position.set(frontFaceX - 0.15, 3.15, hz);
    group.add(s);
    group.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), redMarkerMat, { x: frontFaceX - 0.05, y: 2.45, z: hz, cast: false }));
  }
  for (const dz of [-1, 1]) {
    group.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.15, 6), steel, { x: frontFaceX + 0.05, y: 3.2, z: frontZ + dz * (frontDepth / 2 + 0.02), cast: false }));
  }

  // pilot with hazard stripes and coupler
  const pilotX = -22.32;
  group.add(boxMesh(0.62, 0.86, frontDepth + 0.08, locoDark, { x: pilotX, y: 0.86, z: frontZ }));
  for (let i = 0; i < 7; i++) {
    group.add(boxMesh(0.07, 1.05, 0.2, locoYellow, { x: pilotX - 0.33, y: 0.84, z: frontZ + (i - 3) * 0.58, rx: 0.62, cast: false }));
  }
  group.add(boxMesh(0.46, 0.26, 0.34, locoDark, { x: -22.86, y: 0.85, z: frontZ }));
  group.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10), steel, { x: -23.05, y: 0.85, z: frontZ, rz: Math.PI / 2 }));

  // warm warning beacon on top of the cab front
  group.add(mesh(new THREE.SphereGeometry(0.14, 12, 8), assets.mats.beacon, { x: -17.9, y: FLOOR_Y + 4.15, z: 0.65, cast: false }));
  const bs = glowSprite('#ffb13b', 1.8, 0.5);
  bs.position.set(-17.9, FLOOR_Y + 4.15, 0.7);
  group.add(bs);

  // grab rails near entrance
  for (const dz of [1.55, 1.95]) {
    group.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8), steel, { x: 2.65, y: FLOOR_Y + 1.5, z: dz, cast: false }));
  }

  // huge drive wheels & coupling rod in front of the cab cutaway
  const wheels = [];
  const wheelMat = std('#2f3942', { roughness: 0.4, metalness: 0.78 });
  const rimMat = std('#b63030', { roughness: 0.45, metalness: 0.35 });
  const wheelGeo = new THREE.CylinderGeometry(1.08, 1.08, 0.34, 28);
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(0.82, 0.09, 8, 26);
  for (const wx of [-5.4, -9.2, -13.0]) {
    const w = new THREE.Group();
    w.position.set(wx, 0.42, 2.5);
    w.add(mesh(wheelGeo, wheelMat));
    w.add(mesh(rimGeo, rimMat, { z: 0.2, cast: false }));
    w.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.42, 14), rimMat, { rx: Math.PI / 2, cast: false }));
    for (let i = 0; i < 8; i++) {
      const sp = mesh(new THREE.BoxGeometry(0.14, 0.78, 0.15), rimMat, { y: 0.52, rz: (i / 8) * TAU, cast: false });
      w.add(sp);
    }
    // crank pin so the coupling rod visibly moves
    w.add(mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.46, 10), steel, { x: 0.34, y: 0.1, rx: Math.PI / 2, cast: false }));
    group.add(w);
    wheels.push(w);
  }
  // small leading wheels under the nose
  const frontWheelGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.22, 16);
  frontWheelGeo.rotateX(Math.PI / 2);
  const frontHubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.245, 10);
  frontHubGeo.rotateX(Math.PI / 2);
  const frontWheelMat = std('#3d4852', { roughness: 0.36, metalness: 0.8 });
  for (const wx of [-20.45, -19.15]) {
    const w = new THREE.Group();
    w.position.set(wx, 0.72, 2.42);
    w.add(mesh(frontWheelGeo, frontWheelMat, { cast: false }));
    w.add(mesh(frontHubGeo, locoBlue, { cast: false }));
    group.add(w);
    wheels.push(w);
  }
  const rod = boxMesh(8.4, 0.17, 0.14, steel, { x: -9.2, y: 0.5, z: 2.85 });
  group.add(rod);

  return { group, leverArm, wheels, rod };
}

export { TAU };
