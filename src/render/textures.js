// Procedural CanvasTextures for the train, stations, city and cab. All artwork here is original (MIT).
import * as THREE from 'three';

const FONT_DISPLAY = "'Bungee', 'Archivo Variable', sans-serif";
const FONT_UI = "'Archivo Variable', 'Archivo', sans-serif";

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

export function canvasTexture(canvas, { repeat = null, anisotropy = 8, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 24, family = FONT_UI, weight = 700, color = '#fff', align = 'left', baseline = 'alphabetic', stroke = null, strokeWidth = 0, letterSpacing = 0 } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = color;
  if (letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`;
  if (stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = stroke;
    ctx.strokeText(str, x, y);
  }
  ctx.fillText(str, x, y);
  ctx.restore();
}

function fitText(ctx, str, maxWidth, size, family, weight = 400) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(str).width <= maxWidth) break;
    s -= 2;
  } while (s > 10);
  return s;
}

// ------------------------------------------------------------------ shared sprites
let glowCache = null;
export function glowTexture() {
  if (glowCache) return glowCache;
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowCache = canvasTexture(canvas, { anisotropy: 2 });
  return glowCache;
}

let softDotCache = null;
export function softDotTexture() {
  if (softDotCache) return softDotCache;
  const { canvas, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  softDotCache = canvasTexture(canvas, { anisotropy: 2 });
  return softDotCache;
}

// ------------------------------------------------------------------ passenger coach side
export function makeCoachSideTextures(carLabel) {
  const W = 1024;
  const H = 176;
  const a = makeCanvas(W, H);
  const b = makeCanvas(W, H);
  const { ctx } = a;
  const e = b.ctx;

  // base livery
  const body = ctx.createLinearGradient(0, 0, 0, H);
  body.addColorStop(0, '#f7f4ea');
  body.addColorStop(0.55, '#e9ebea');
  body.addColorStop(1, '#cfd7dc');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, W, H);

  // roof shadow
  ctx.fillStyle = '#aeb8c0';
  ctx.fillRect(0, 0, W, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(0, 7, W, 2);

  // navy lower body
  const navy = ctx.createLinearGradient(0, 112, 0, H);
  navy.addColorStop(0, '#1b3f70');
  navy.addColorStop(1, '#0e2444');
  ctx.fillStyle = navy;
  ctx.fillRect(0, 112, W, H - 112);

  // celeste band + sun pinstripe
  ctx.fillStyle = '#5fbcec';
  ctx.fillRect(0, 96, W, 11);
  ctx.fillStyle = '#ffcd4b';
  ctx.fillRect(0, 107, W, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(0, 96, W, 2);

  // subtle panel seams
  ctx.strokeStyle = 'rgba(20,40,70,0.12)';
  ctx.lineWidth = 1;
  for (let x = 32; x < W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, 112);
    ctx.stroke();
  }

  // emissive canvas
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);

  // doors near both ends
  const drawDoor = (x) => {
    ctx.fillStyle = 'rgba(18,38,66,0.12)';
    roundRect(ctx, x, 14, 72, 152, 5);
    ctx.fill();
    ctx.strokeStyle = '#193a66';
    ctx.lineWidth = 3;
    roundRect(ctx, x, 14, 72, 152, 5);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 36, 16);
    ctx.lineTo(x + 36, 164);
    ctx.stroke();
    // door windows
    for (const dx of [9, 42]) {
      roundRect(ctx, x + dx, 36, 22, 48, 5);
      const g = ctx.createLinearGradient(0, 36, 0, 84);
      g.addColorStop(0, '#203d5f');
      g.addColorStop(1, '#0b1a2d');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#b8c2c8';
      ctx.lineWidth = 2;
      ctx.stroke();
      roundRect(e, x + dx, 36, 22, 48, 5);
      const ge = e.createLinearGradient(0, 36, 0, 84);
      ge.addColorStop(0, '#ffe9b0');
      ge.addColorStop(1, '#c47b35');
      e.fillStyle = ge;
      e.fill();
    }
    // handles
    ctx.fillStyle = '#d6dde2';
    roundRect(ctx, x + 28, 106, 5, 26, 2);
    ctx.fill();
    roundRect(ctx, x + 39, 106, 5, 26, 2);
    ctx.fill();
    // step
    ctx.fillStyle = '#0a182c';
    ctx.fillRect(x - 2, 159, 76, 5);
  };
  drawDoor(52);
  drawDoor(900);

  // windows row
  const winCount = 8;
  const winW = 58;
  const gap = 28;
  const startX = 184;
  for (let i = 0; i < winCount; i++) {
    const x = startX + i * (winW + gap);
    const y = 32;
    const h = 58;
    roundRect(ctx, x, y, winW, h, 9);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#1e3e64');
    g.addColorStop(0.55, '#214b72');
    g.addColorStop(1, '#101f33');
    ctx.fillStyle = g;
    ctx.fill();
    // warm interior hint
    const warm = ctx.createLinearGradient(0, y + h * 0.45, 0, y + h);
    warm.addColorStop(0, 'rgba(255,190,100,0)');
    warm.addColorStop(1, 'rgba(255,186,95,0.38)');
    ctx.fillStyle = warm;
    ctx.fill();
    // reflection
    ctx.save();
    roundRect(ctx, x, y, winW, h, 9);
    ctx.clip();
    ctx.fillStyle = 'rgba(160,220,255,0.20)';
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + 26, y);
    ctx.lineTo(x + 8, y + h);
    ctx.lineTo(x - 10, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#2c4a69';
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, winW, h, 9);
    ctx.stroke();
    // top frame highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 8, y - 1);
    ctx.lineTo(x + winW - 8, y - 1);
    ctx.stroke();

    // emissive window
    roundRect(e, x, y, winW, h, 9);
    const ge = e.createLinearGradient(0, y, 0, y + h);
    ge.addColorStop(0, '#ffe9b4');
    ge.addColorStop(0.6, '#f3b25e');
    ge.addColorStop(1, '#9a5426');
    e.fillStyle = ge;
    e.fill();
    e.fillStyle = '#000';
    roundRect(e, x + winW / 2 - 1.5, y, 3, h, 1);
    e.fill();
    e.fillRect(x, y + h * 0.52, winW, 3);
  }

  // door top lamps
  for (const x of [88, 936]) {
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.arc(x, 24, 4, 0, Math.PI * 2);
    ctx.fill();
    e.fillStyle = '#ffdf8d';
    e.beginPath();
    e.arc(x, 24, 6, 0, Math.PI * 2);
    e.fill();
  }

  // lettering on navy band
  text(ctx, 'TRENES ARGENTINOS', 160, 137, { size: 24, family: FONT_DISPLAY, color: '#f6f0e2', letterSpacing: 1 });
  text(ctx, 'FCG ROCA', 862, 136, { size: 23, family: FONT_DISPLAY, color: '#ffd45f', align: 'right' });
  text(ctx, `COCHE ${carLabel}  ·  BUENOS AIRES — MAR DEL PLATA`, 512, 160, { size: 15, family: FONT_UI, weight: 700, color: '#bfe3fa', align: 'center', letterSpacing: 1.5 });

  // little fileteado curls on the navy band corners
  ctx.strokeStyle = '#ffd45f';
  ctx.lineWidth = 2;
  for (const [cx, dir] of [
    [146, 1],
    [878, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, 148);
    ctx.bezierCurveTo(cx + 14 * dir, 128, cx + 34 * dir, 160, cx + 12 * dir, 154);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 6 * dir, 142, 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // thin yellow line along bottom
  ctx.fillStyle = '#ffcd4b';
  ctx.fillRect(0, 168, W, 3);

  return {
    map: canvasTexture(a.canvas),
    emissiveMap: canvasTexture(b.canvas),
  };
}

// ------------------------------------------------------------------ locomotive side
export function makeLocoSideTextures(number = '305') {
  const W = 1024;
  const H = 200;
  const a = makeCanvas(W, H);
  const b = makeCanvas(W, H);
  const { ctx } = a;
  const e = b.ctx;
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);

  // body deep blue
  const body = ctx.createLinearGradient(0, 0, 0, H);
  body.addColorStop(0, '#214b82');
  body.addColorStop(0.5, '#173a66');
  body.addColorStop(1, '#0d2445');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, W, H);

  // yellow nose (front is canvas left)
  const nose = ctx.createLinearGradient(0, 0, 190, 0);
  nose.addColorStop(0, '#ffd34f');
  nose.addColorStop(0.72, '#ffc53a');
  nose.addColorStop(1, 'rgba(255,197,58,0)');
  ctx.fillStyle = nose;
  ctx.fillRect(0, 0, 190, H);

  // stripes
  ctx.fillStyle = '#62c1ee';
  ctx.fillRect(0, 142, W, 15);
  ctx.fillStyle = '#f7f2e6';
  ctx.fillRect(0, 157, W, 7);
  ctx.fillStyle = '#ffcf4a';
  ctx.fillRect(0, 164, W, 4);

  // roof edge
  ctx.fillStyle = '#93a5b5';
  ctx.fillRect(0, 0, W, 8);
  ctx.fillStyle = '#66798a';
  ctx.fillRect(0, 8, W, 3);

  // cab section (front, x 110..260)
  ctx.fillStyle = 'rgba(7,18,38,0.38)';
  roundRect(ctx, 112, 26, 150, 98, 12);
  ctx.fill();
  ctx.strokeStyle = '#0b1b33';
  ctx.lineWidth = 5;
  roundRect(ctx, 112, 26, 150, 98, 12);
  ctx.stroke();
  for (const [x, w] of [
    [126, 54],
    [194, 54],
  ]) {
    roundRect(ctx, x, 38, w, 62, 8);
    const g = ctx.createLinearGradient(0, 38, 0, 100);
    g.addColorStop(0, '#315b84');
    g.addColorStop(1, '#0a1a2f');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#a9bccc';
    ctx.lineWidth = 3;
    ctx.stroke();
    roundRect(e, x, 38, w, 62, 8);
    const ge = e.createLinearGradient(0, 38, 0, 100);
    ge.addColorStop(0, '#ffe6a8');
    ge.addColorStop(1, '#b4692f');
    e.fillStyle = ge;
    e.fill();
    e.fillStyle = '#000';
    e.fillRect(x + w / 2 - 2, 38, 4, 62);
  }
  // cab door
  ctx.strokeStyle = '#0f2544';
  ctx.lineWidth = 3;
  roundRect(ctx, 272, 24, 74, 152, 7);
  ctx.stroke();
  ctx.fillStyle = '#c7d6e2';
  roundRect(ctx, 282, 126, 6, 24, 2);
  ctx.fill();

  // long hood panels & grilles
  for (let i = 0; i < 6; i++) {
    const gx = 384 + i * 96;
    ctx.fillStyle = 'rgba(5,16,34,0.45)';
    roundRect(ctx, gx, 52, 68, 56, 6);
    ctx.fill();
    ctx.strokeStyle = '#0a1c36';
    ctx.lineWidth = 2;
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      ctx.moveTo(gx + 6, 60 + k * 7);
      ctx.lineTo(gx + 62, 60 + k * 7);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3f6a9d';
    ctx.lineWidth = 2;
    roundRect(ctx, gx, 52, 68, 56, 6);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(140,190,235,0.18)';
  ctx.lineWidth = 2;
  for (const x of [362, 372, 970, 984]) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, 140);
    ctx.stroke();
  }

  // big lettering
  text(ctx, 'TRENES ARGENTINOS', 372, 34, { size: 25, family: FONT_DISPLAY, color: '#f8f3e7', letterSpacing: 1.5 });
  text(ctx, 'FCG ROCA', 972, 36, { size: 25, family: FONT_DISPLAY, color: '#ffd35a', align: 'right' });
  text(ctx, number, 620, 138, { size: 58, family: FONT_DISPLAY, color: '#ffd35a', align: 'center', stroke: '#0b2444', strokeWidth: 6 });
  text(ctx, 'EMD GT22 · LARGA DISTANCIA', 372, 190, { size: 16, family: FONT_UI, weight: 700, color: '#bfe3fa', letterSpacing: 1.5 });
  text(ctx, 'MAR DEL PLATA', 972, 190, { size: 16, family: FONT_UI, weight: 700, color: '#ffd35a', align: 'right', letterSpacing: 1.5 });

  // front headlight marks near nose
  ctx.fillStyle = '#fff3c4';
  roundRect(ctx, 26, 58, 18, 24, 6);
  ctx.fill();
  ctx.strokeStyle = '#5f4a16';
  ctx.lineWidth = 3;
  ctx.stroke();
  roundRect(e, 26, 58, 18, 24, 6);
  e.fillStyle = '#fff0b4';
  e.fill();
  ctx.fillStyle = '#d8292f';
  roundRect(ctx, 28, 98, 14, 12, 4);
  ctx.fill();

  // rivets
  ctx.fillStyle = 'rgba(210,230,250,0.25)';
  for (let x = 300; x < W; x += 46) {
    ctx.beginPath();
    ctx.arc(x, 174, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: canvasTexture(a.canvas),
    emissiveMap: canvasTexture(b.canvas),
  };
}

export function makeLocoNumberTexture(number = '305') {
  const { canvas, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = '#0e1c30';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#ffcf4a';
  ctx.lineWidth = 10;
  roundRect(ctx, 8, 8, 240, 112, 14);
  ctx.stroke();
  text(ctx, String(number), 128, 88, { size: 76, family: FONT_DISPLAY, color: '#ffcf4a', align: 'center' });
  return canvasTexture(canvas);
}

// ------------------------------------------------------------------ interior wall
export function makeInteriorWallTexture(carNumber) {
  const W = 1024;
  const H = 180;
  const { canvas, ctx } = makeCanvas(W, H);

  // wall
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f4ead4');
  g.addColorStop(0.62, '#e8d9bb');
  g.addColorStop(0.66, '#d8c6a5');
  g.addColorStop(1, '#7c553b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // upper wall panel lines
  ctx.strokeStyle = 'rgba(120,90,55,0.16)';
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 114);
    ctx.stroke();
  }
  // wainscot
  ctx.fillStyle = '#7d5338';
  ctx.fillRect(0, 120, W, H - 120);
  ctx.fillStyle = 'rgba(255,220,160,0.16)';
  ctx.fillRect(0, 120, W, 3);
  ctx.fillStyle = '#a8784d';
  ctx.fillRect(0, 116, W, 5);
  for (let x = 20; x < W; x += 86) {
    ctx.strokeStyle = 'rgba(36,20,10,0.25)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, 130, 64, 38, 4);
    ctx.stroke();
  }

  // windows: 5 across, each looking out at the changing coast
  const wins = [44, 222, 400, 578, 756];
  const ww = 150;
  const wh = 74;
  const wy = 20;
  wins.forEach((x, i) => {
    // curtains
    ctx.fillStyle = '#f9f0dc';
    ctx.beginPath();
    ctx.moveTo(x - 16, wy - 6);
    ctx.quadraticCurveTo(x - 2, wy + 28, x - 12, wy + wh + 2);
    ctx.lineTo(x - 28, wy + wh + 2);
    ctx.lineTo(x - 28, wy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + ww + 16, wy - 6);
    ctx.quadraticCurveTo(x + ww + 2, wy + 28, x + ww + 12, wy + wh + 2);
    ctx.lineTo(x + ww + 28, wy + wh + 2);
    ctx.lineTo(x + ww + 28, wy - 6);
    ctx.closePath();
    ctx.fill();

    // glass: sunset to night gradient
    roundRect(ctx, x, wy, ww, wh, 10);
    const glass = ctx.createLinearGradient(0, wy, 0, wy + wh);
    glass.addColorStop(0, '#132c5e');
    glass.addColorStop(0.55, '#5f4a82');
    glass.addColorStop(0.8, '#e07866');
    glass.addColorStop(1, '#ffbd70');
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.save();
    roundRect(ctx, x, wy, ww, wh, 10);
    ctx.clip();
    // horizon fields
    ctx.fillStyle = 'rgba(15,28,45,0.72)';
    ctx.beginPath();
    ctx.moveTo(x, wy + wh);
    ctx.lineTo(x, wy + wh - 16);
    ctx.quadraticCurveTo(x + ww * 0.3, wy + wh - 27, x + ww * 0.6, wy + wh - 16);
    ctx.quadraticCurveTo(x + ww * 0.82, wy + wh - 10, x + ww, wy + wh - 22);
    ctx.lineTo(x + ww, wy + wh);
    ctx.closePath();
    ctx.fill();
    // far lights / sea glints
    for (let k = 0; k < 6; k++) {
      const lx = x + 14 + ((k * 37 + i * 13) % (ww - 28));
      ctx.fillStyle = k % 2 ? 'rgba(255,214,120,0.95)' : 'rgba(150,220,255,0.8)';
      ctx.fillRect(lx, wy + wh - 22 - (k % 3) * 3, 3, 3);
    }
    // diagonal reflection
    ctx.fillStyle = 'rgba(180,230,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(x + 18, wy);
    ctx.lineTo(x + 52, wy);
    ctx.lineTo(x + 10, wy + wh);
    ctx.lineTo(x - 24, wy + wh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // window frame
    ctx.strokeStyle = '#1c355a';
    ctx.lineWidth = 6;
    roundRect(ctx, x, wy, ww, wh, 10);
    ctx.stroke();
    ctx.strokeStyle = '#f5e9cf';
    ctx.lineWidth = 2;
    roundRect(ctx, x - 5, wy - 5, ww + 10, wh + 10, 13);
    ctx.stroke();
    // center divider
    ctx.strokeStyle = '#1c355a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + ww / 2, wy + 2);
    ctx.lineTo(x + ww / 2, wy + wh - 2);
    ctx.stroke();
  });

  // framed route poster between last window and car end
  const px = 928;
  ctx.fillStyle = '#152f54';
  roundRect(ctx, px, 22, 76, 92, 5);
  ctx.fill();
  ctx.strokeStyle = '#e8c272';
  ctx.lineWidth = 3;
  roundRect(ctx, px + 5, 27, 66, 82, 3);
  ctx.stroke();
  ctx.fillStyle = '#ffcf4a';
  ctx.beginPath();
  ctx.arc(px + 38, 52, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffcf4a';
  for (let r = 0; r < 4; r++) {
    ctx.beginPath();
    ctx.arc(px + 38, 52, 17 + r * 5, 0.2 + r * 0.1, Math.PI - 0.2 - r * 0.1);
    ctx.stroke();
  }
  text(ctx, 'MAR', px + 38, 90, { size: 13, family: FONT_DISPLAY, color: '#f7f0de', align: 'center' });
  text(ctx, 'DEL PLATA', px + 38, 102, { size: 10, family: FONT_DISPLAY, color: '#f7f0de', align: 'center' });

  // brass plaque with the carriage number
  ctx.fillStyle = '#11294b';
  roundRect(ctx, 430, 2, 250, 28, 7);
  ctx.fill();
  ctx.strokeStyle = '#e4c06a';
  ctx.lineWidth = 2.5;
  roundRect(ctx, 434, 5, 242, 22, 5);
  ctx.stroke();
  text(ctx, `COCHE ${carNumber}  ·  PULLMAN`, 555, 21, { size: 15, family: FONT_DISPLAY, color: '#ffe4a0', align: 'center' });

  return canvasTexture(canvas);
}

// ------------------------------------------------------------------ generic surfaces
export function makeHazardStripeTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#ffcc33';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#15161a';
  for (let i = -128; i < 256; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 22, 0);
    ctx.lineTo(i + 22 + 128, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  return canvasTexture(canvas, { repeat: [3, 1] });
}

export function makeGantrySignTexture(label = '¡AGACHATE!') {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.clearRect(0, 0, 512, 160);
  ctx.fillStyle = '#15171c';
  roundRect(ctx, 4, 4, 504, 152, 18);
  ctx.fill();
  ctx.fillStyle = '#ffcf4a';
  roundRect(ctx, 12, 12, 488, 136, 13);
  ctx.fill();
  ctx.strokeStyle = '#15171c';
  ctx.lineWidth = 6;
  roundRect(ctx, 21, 21, 470, 118, 9);
  ctx.stroke();
  text(ctx, label, 256, 82, { size: 62, family: FONT_DISPLAY, color: '#15171c', align: 'center' });
  text(ctx, '▼  PUENTE BAJO · CABINA  ▼', 256, 124, { size: 20, family: FONT_UI, weight: 800, color: '#15171c', align: 'center', letterSpacing: 2 });
  return canvasTexture(canvas);
}

export function makeBridgeWarningTexture() {
  const { canvas, ctx } = makeCanvas(640, 240);
  ctx.clearRect(0, 0, 640, 240);
  // dark frame + bright yellow board
  ctx.fillStyle = '#15171c';
  roundRect(ctx, 4, 4, 632, 232, 24);
  ctx.fill();
  ctx.fillStyle = '#ffcf4a';
  roundRect(ctx, 14, 14, 612, 212, 16);
  ctx.fill();
  // hazard stripe band along the top
  ctx.save();
  roundRect(ctx, 14, 14, 612, 212, 16);
  ctx.clip();
  ctx.fillStyle = '#15171c';
  for (let x = -80; x < 720; x += 52) {
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x + 24, 14);
    ctx.lineTo(x + 4, 58);
    ctx.lineTo(x - 20, 58);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // inner panel
  ctx.fillStyle = '#ffe08a';
  roundRect(ctx, 26, 68, 588, 144, 12);
  ctx.fill();
  ctx.strokeStyle = '#15171c';
  ctx.lineWidth = 5;
  roundRect(ctx, 26, 68, 588, 144, 12);
  ctx.stroke();
  // warning copy
  text(ctx, '¡PUENTE BAJO!', 320, 134, { size: 64, family: FONT_DISPLAY, color: '#15171c', align: 'center' });
  // bottom key pill
  ctx.fillStyle = '#15171c';
  roundRect(ctx, 74, 154, 492, 44, 12);
  ctx.fill();
  ctx.fillStyle = '#ffcf4a';
  roundRect(ctx, 84, 161, 44, 30, 7);
  ctx.fill();
  text(ctx, 'S', 106, 184, { size: 24, family: FONT_DISPLAY, color: '#15171c', align: 'center' });
  text(ctx, 'AGACHATE · VIENE EL PUENTE', 352, 184, { size: 24, family: FONT_UI, weight: 800, color: '#fff3cf', align: 'center', letterSpacing: 1 });
  return canvasTexture(canvas);
}

export function makeHatchSignTexture() {
  const { canvas, ctx } = makeCanvas(256, 96);
  ctx.fillStyle = '#12294a';
  roundRect(ctx, 2, 2, 252, 92, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffcf4a';
  ctx.lineWidth = 5;
  roundRect(ctx, 8, 8, 240, 80, 10);
  ctx.stroke();
  text(ctx, 'ESCOTILLA', 128, 44, { size: 32, family: FONT_DISPLAY, color: '#ffe19a', align: 'center' });
  text(ctx, '▼  ENTRÁ AL TREN  ▼', 128, 73, { size: 17, family: FONT_UI, weight: 800, color: '#bfe6ff', align: 'center', letterSpacing: 1.5 });
  return canvasTexture(canvas);
}

export function makeStationSignTexture(name, km, small = 'FCG ROCA · RAMAL CONSTITUCIÓN – MAR DEL PLATA – MIRAMAR') {
  const { canvas, ctx } = makeCanvas(640, 220);
  // board
  ctx.fillStyle = '#f4ecd9';
  roundRect(ctx, 4, 4, 632, 212, 22);
  ctx.fill();
  ctx.strokeStyle = '#14315c';
  ctx.lineWidth = 10;
  roundRect(ctx, 12, 12, 616, 196, 16);
  ctx.stroke();
  ctx.strokeStyle = '#5fbcec';
  ctx.lineWidth = 5;
  roundRect(ctx, 26, 26, 588, 168, 10);
  ctx.stroke();
  // header band
  ctx.fillStyle = '#14315c';
  roundRect(ctx, 34, 34, 572, 38, 8);
  ctx.fill();
  text(ctx, 'TRENES ARGENTINOS  ·  FCG ROCA', 320, 60, { size: 21, family: FONT_DISPLAY, color: '#ffe19a', align: 'center', letterSpacing: 1 });
  // station name
  const size = fitText(ctx, name, 520, 76, FONT_DISPLAY);
  text(ctx, name, 320, 136, { size, family: FONT_DISPLAY, color: '#14315c', align: 'center' });
  // footer
  ctx.fillStyle = '#ffcf4a';
  ctx.beginPath();
  ctx.arc(68, 178, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14315c';
  ctx.beginPath();
  ctx.arc(68, 178, 8, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, `KM ${km}`, 100, 186, { size: 24, family: FONT_DISPLAY, color: '#14315c' });
  text(ctx, 'RAMAL CONSTITUCIÓN – MAR DEL PLATA', 604, 184, { size: 17, family: FONT_UI, weight: 800, color: '#3b5f8a', align: 'right', letterSpacing: 1 });
  // fileteado curls
  ctx.strokeStyle = '#d09b2c';
  ctx.lineWidth = 3;
  for (const [x, dir] of [
    [560, -1],
    [600, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x, 198);
    ctx.bezierCurveTo(x - 8 * dir, 170, x - 34 * dir, 196, x - 14 * dir, 190);
    ctx.stroke();
  }
  ctx.fillStyle = '#14315c';
  ctx.fillRect(140, 196, 330, 3);
  void small;
  return canvasTexture(canvas);
}

export function makeBallastTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#6c5b4e';
  ctx.fillRect(0, 0, 256, 256);
  let s = 1234567;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 1700; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 1 + rnd() * 2.6;
    const shade = 70 + Math.floor(rnd() * 80);
    ctx.fillStyle = `rgb(${shade + 20},${shade + 8},${shade - 4})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(canvas, { repeat: [52, 3] });
}

export function makeFieldRowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, 128, 128);
  // crop rows: alternating broad swaths, furrows and sunlit edges
  let s = 424242;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, y, 128, 6);
    ctx.fillStyle = 'rgba(58,54,40,0.36)';
    ctx.fillRect(0, y + 9, 128, 3);
    ctx.fillStyle = 'rgba(60,55,40,0.18)';
    ctx.fillRect(0, y + 14, 128, 2);
  }
  for (let i = 0; i < 320; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,252,235,0.22)' : 'rgba(40,36,26,0.24)';
    ctx.fillRect(x, y, 2 + rnd() * 5, 1 + rnd() * 1.6);
  }
  return canvasTexture(canvas, { repeat: [1, 3] });
}

export function makeCarpetTexture() {
  const { canvas, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = '#1b2b4a';
  ctx.fillRect(0, 0, 256, 128);
  // woven diamond pattern
  ctx.strokeStyle = 'rgba(232,196,112,0.35)';
  ctx.lineWidth = 3;
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 32, 20);
    ctx.lineTo(x + 64, 64);
    ctx.lineTo(x + 32, 108);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(95,188,236,0.22)';
  ctx.fillRect(0, 58, 256, 12);
  ctx.fillStyle = 'rgba(232,196,112,0.5)';
  ctx.fillRect(0, 0, 256, 4);
  ctx.fillRect(0, 124, 256, 4);
  return canvasTexture(canvas, { repeat: [1, 1] });
}

export function makeDiamondPlateTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#5d6a74');
  g.addColorStop(0.5, '#47535c');
  g.addColorStop(1, '#5b6871');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(220,235,245,0.35)';
  ctx.lineWidth = 3;
  for (let y = 10; y < 256; y += 32) {
    for (let x = 10; x < 256; x += 32) {
      const flip = ((x / 32 + y / 32) | 0) % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(x + (flip ? 0 : 12), y + (flip ? 12 : 0));
      ctx.lineTo(x + (flip ? 12 : 0), y + (flip ? 0 : 12));
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(10,16,22,0.25)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  return canvasTexture(canvas, { repeat: [7, 2] });
}

// ------------------------------------------------------------------ city / coast
const CITY_PALETTES = [
  ['#d9c7a8', '#f2dfc0', '#8a6a52', '#ffdf8e'],
  ['#b9c8d6', '#dbe6ee', '#475c73', '#fff0b8'],
  ['#e2b59c', '#f5d2b8', '#7a4b3d', '#ffe2a0'],
  ['#c9c1b4', '#e9e1d2', '#5d574d', '#fff2c4'],
  ['#9db8c4', '#cfe2e8', '#35505e', '#ffe6a4'],
  ['#d8b08b', '#f0ceab', '#6c4a35', '#ffecbc'],
];

export function makeCityBuildingTextures(variant, seed = 1) {
  const W = 128;
  const H = 256;
  const a = makeCanvas(W, H);
  const b = makeCanvas(W, H);
  const { ctx } = a;
  const e = b.ctx;
  const [dark, light, trim, glow] = CITY_PALETTES[variant % CITY_PALETTES.length];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);

  // facade bands
  ctx.fillStyle = 'rgba(40,35,30,0.22)';
  for (let y = 0; y < H; y += 32) ctx.fillRect(0, y, W, 3);
  ctx.fillStyle = trim;
  ctx.fillRect(0, 0, W, 10);
  ctx.fillRect(0, H - 14, W, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(0, 10, W, 3);

  let s = (seed * 9301 + variant * 49297 + 233280) >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const cols = 4;
  const rows = 8;
  const cw = 18;
  const ch = 15;
  const gx = (W - cols * cw) / (cols + 1);
  const gy = 18;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = gx + c * (cw + gx);
      const y = gy + r * (ch + 11);
      const lit = rnd() < 0.58;
      ctx.fillStyle = '#1b2738';
      roundRect(ctx, x, y, cw, ch, 2);
      ctx.fill();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (lit) {
        roundRect(e, x, y, cw, ch, 2);
        e.fillStyle = rnd() < 0.72 ? glow : '#9bd8ff';
        e.fill();
        e.fillStyle = '#000';
        e.fillRect(x + cw / 2 - 1, y, 2, ch);
      }
      // balconies
      if ((r + variant) % 3 === 0) {
        ctx.fillStyle = trim;
        ctx.fillRect(x - 3, y + ch, cw + 6, 3);
      }
    }
  }
  // ground floor awning
  ctx.fillStyle = trim;
  ctx.fillRect(0, 218, W, 12);
  ctx.fillStyle = '#232c3a';
  roundRect(ctx, 30, 230, 68, 26, 5);
  ctx.fill();

  return { map: canvasTexture(a.canvas), emissiveMap: canvasTexture(b.canvas) };
}

export function makeCitySignTexture(label = 'MAR DEL PLATA') {
  const { canvas, ctx } = makeCanvas(1024, 256);
  ctx.fillStyle = '#0d1a33';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#ffcf4a';
  ctx.lineWidth = 14;
  ctx.strokeRect(16, 16, 992, 224);
  ctx.strokeStyle = '#5fbcec';
  ctx.lineWidth = 5;
  ctx.strokeRect(34, 34, 956, 188);
  const size = fitText(ctx, label, 900, 132, FONT_DISPLAY);
  text(ctx, label, 512, 164, {
    size,
    family: FONT_DISPLAY,
    color: '#fff0b8',
    align: 'center',
    stroke: '#ffb93c',
    strokeWidth: 14,
  });
  text(ctx, label, 512, 164, { size, family: FONT_DISPLAY, color: '#fff7df', align: 'center' });
  return canvasTexture(canvas);
}

export function makeGaugeTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#25394a');
  g.addColorStop(1, '#12212d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#5f7a8b';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 244);
  // rivets
  ctx.fillStyle = '#8aa1ae';
  for (let x = 24; x < 512; x += 58) {
    for (const y of [22, 234]) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const gauges = [
    { x: 105, label: 'VELOCIDAD', v: 0.72, color: '#ff6b5e' },
    { x: 256, label: 'PRESIÓN', v: 0.55, color: '#ffcf4a' },
    { x: 407, label: 'FRENO', v: 0.28, color: '#5fbcec' },
  ];
  for (const ga of gauges) {
    ctx.fillStyle = '#e9c57a';
    ctx.beginPath();
    ctx.arc(ga.x, 112, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7f0df';
    ctx.beginPath();
    ctx.arc(ga.x, 112, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#182a3a';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
      ctx.beginPath();
      ctx.moveTo(ga.x + Math.cos(a) * 44, 112 + Math.sin(a) * 44);
      ctx.lineTo(ga.x + Math.cos(a) * 52, 112 + Math.sin(a) * 52);
      ctx.stroke();
    }
    ctx.fillStyle = '#c82f37';
    ctx.beginPath();
    ctx.arc(ga.x, 112, 7, 0, Math.PI * 2);
    ctx.fill();
    const na = Math.PI * 0.78 + ga.v * Math.PI * 1.44;
    ctx.strokeStyle = '#b6232a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ga.x, 112);
    ctx.lineTo(ga.x + Math.cos(na) * 42, 112 + Math.sin(na) * 42);
    ctx.stroke();
    text(ctx, ga.label, ga.x, 212, { size: 20, family: FONT_DISPLAY, color: '#ffe4a0', align: 'center' });
  }
  text(ctx, 'LOCOMOTORA 305 · FCG ROCA', 256, 178, { size: 12, family: FONT_UI, weight: 800, color: '#9fc4d8', align: 'center', letterSpacing: 2 });
  return canvasTexture(canvas);
}

export function makeWindshieldTexture() {
  const { canvas, ctx } = makeCanvas(512, 320);
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, '#050d20');
  g.addColorStop(0.55, '#14264d');
  g.addColorStop(0.7, '#3a3e72');
  g.addColorStop(1, '#12233f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 320);
  // stars
  let s = 77123;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(255,248,225,${0.35 + rnd() * 0.55})`;
    ctx.fillRect(rnd() * 512, rnd() * 180, rnd() < 0.2 ? 2 : 1.2, rnd() < 0.2 ? 2 : 1.2);
  }
  // moon
  ctx.fillStyle = '#f4e8c2';
  ctx.beginPath();
  ctx.arc(392, 62, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1933';
  ctx.beginPath();
  ctx.arc(404, 54, 25, 0, Math.PI * 2);
  ctx.fill();
  // sea horizon
  ctx.fillStyle = '#0b2444';
  ctx.fillRect(0, 198, 512, 122);
  ctx.fillStyle = 'rgba(120,170,230,0.22)';
  for (let i = 0; i < 20; i++) ctx.fillRect(20 + rnd() * 480, 204 + i * 5 + rnd() * 2, 20 + rnd() * 60, 2);
  // moon path
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(255,238,190,${0.5 - i * 0.028})`;
    ctx.fillRect(386 - i * 2.4, 202 + i * 7, 14 + i * 4.8, 3);
  }
  // city skyline silhouette with lights
  for (let i = 0; i < 18; i++) {
    const w = 22 + rnd() * 34;
    const h = 34 + rnd() * 88;
    const x = i * 29 - 10;
    ctx.fillStyle = '#0a152a';
    ctx.fillRect(x, 200 - h, w, h + 4);
    for (let k = 0; k < 10; k++) {
      ctx.fillStyle = rnd() < 0.55 ? 'rgba(255,212,120,0.95)' : 'rgba(140,215,255,0.8)';
      ctx.fillRect(x + 4 + (k % 3) * 8, 204 - h + Math.floor(k / 3) * 12, 4, 5);
    }
  }
  // rails converging to horizon
  ctx.strokeStyle = 'rgba(190,220,245,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(246, 210);
  ctx.lineTo(130, 320);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(266, 210);
  ctx.lineTo(390, 320);
  ctx.stroke();
  return canvasTexture(canvas);
}

export function makePosterTexture(kind = 0) {
  const { canvas, ctx } = makeCanvas(128, 180);
  if (kind === 0) {
    ctx.fillStyle = '#f7eed7';
    ctx.fillRect(0, 0, 128, 180);
    ctx.fillStyle = '#ffb540';
    ctx.beginPath();
    ctx.arc(64, 72, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c3f70';
    ctx.fillRect(0, 124, 128, 56);
    ctx.strokeStyle = '#ffcf4a';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(64, 126, 16 + i * 12, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, 'MAR DEL', 64, 31, { size: 19, family: FONT_DISPLAY, color: '#14315c', align: 'center' });
    text(ctx, 'PLATA', 64, 51, { size: 19, family: FONT_DISPLAY, color: '#14315c', align: 'center' });
    text(ctx, 'LA FELIZ', 64, 162, { size: 22, family: FONT_DISPLAY, color: '#ffe4a0', align: 'center' });
  } else {
    ctx.fillStyle = '#173a66';
    ctx.fillRect(0, 0, 128, 180);
    ctx.strokeStyle = '#ffcf4a';
    ctx.lineWidth = 6;
    ctx.strokeRect(7, 7, 114, 166);
    // shield
    ctx.fillStyle = '#5fbcec';
    ctx.beginPath();
    ctx.moveTo(64, 28);
    ctx.lineTo(96, 40);
    ctx.lineTo(92, 88);
    ctx.quadraticCurveTo(64, 118, 36, 88);
    ctx.lineTo(32, 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f7f1e3';
    ctx.fillRect(38, 58, 52, 12);
    ctx.fillStyle = '#ffcf4a';
    ctx.beginPath();
    ctx.arc(64, 64, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'FCG', 64, 138, { size: 24, family: FONT_DISPLAY, color: '#ffe4a0', align: 'center' });
    text(ctx, 'ROCA', 64, 160, { size: 18, family: FONT_DISPLAY, color: '#bfe6ff', align: 'center' });
  }
  return canvasTexture(canvas);
}

export function makeBrakeSignTexture() {
  const { canvas, ctx } = makeCanvas(512, 224);
  ctx.fillStyle = '#7a161b';
  roundRect(ctx, 4, 4, 504, 216, 20);
  ctx.fill();
  ctx.strokeStyle = '#ffcf4a';
  ctx.lineWidth = 12;
  roundRect(ctx, 16, 16, 480, 192, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffcf4a';
  roundRect(ctx, 34, 34, 444, 76, 10);
  ctx.fill();
  text(ctx, 'FRENO', 256, 92, { size: 58, family: FONT_DISPLAY, color: '#5a0f13', align: 'center' });
  text(ctx, 'DE EMERGENCIA', 256, 168, { size: 39, family: FONT_DISPLAY, color: '#fff0c8', align: 'center' });
  text(ctx, 'TIRÁ LA PALANCA · SOLO CON LLAVE', 256, 198, { size: 17, family: FONT_UI, weight: 800, color: '#ffcf4a', align: 'center', letterSpacing: 1.5 });
  return canvasTexture(canvas);
}

export function makeBarrelTexture(label = 'YPF') {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#e9dcc4';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1c3f70';
  ctx.fillRect(0, 24, 128, 16);
  ctx.fillRect(0, 88, 128, 16);
  ctx.fillStyle = '#ffcf4a';
  ctx.fillRect(0, 44, 128, 6);
  ctx.fillRect(0, 78, 128, 6);
  text(ctx, label, 64, 74, { size: 28, family: FONT_DISPLAY, color: '#14315c', align: 'center' });
  return canvasTexture(canvas);
}
