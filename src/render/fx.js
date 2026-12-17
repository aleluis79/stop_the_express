// Pixel-art overlay effects powered by the installed `pixelfx` library (MIT).
// Gameplay bursts draw on a 480x270 canvas; full-screen transitions use pixelfx's native 320x180 screen space.
import { createFrame, clearFrame, createFx, composite } from 'pixelfx';
import * as collectBurst from 'pixelfx/fx/pickups/collect-burst';
import * as hitSpark from 'pixelfx/fx/impacts/hit-spark';
import * as critHit from 'pixelfx/fx/impacts/crit-hit';
import * as comboCounter from 'pixelfx/fx/ui/combo-counter';
import * as confetti from 'pixelfx/fx/ui/confetti';
import * as pixelDissolve from 'pixelfx/fx/transitions/pixel-dissolve';

export const FX_W = 480;
export const FX_H = 270;
const SW = 320;
const SH = 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const PALETTES = {
  medialuna: ['#3a1d08', '#6e3e12', '#a86224', '#d9953f', '#ffc65c', '#ffe08c', '#fff4c8', '#ffffff'],
  mate: ['#06242c', '#0b4a4f', '#12756e', '#2cb9a0', '#63e0c8', '#a8f5e4', '#e4fffa', '#ffffff'],
  key: ['#3a2706', '#6b4a0c', '#a87716', '#d9a02f', '#ffcb4d', '#ffe38a', '#fff4c4', '#ffffff'],
  hit: ['#3a0a0c', '#7a1012', '#b71c1c', '#e6392f', '#ff7a3c', '#ffc23d', '#fff09a', '#ffffff'],
  bird: ['#2a1a08', '#5c3b12', '#9a6a24', '#d9953f', '#ffc45a', '#ffe49a', '#fff6d6', '#ffffff'],
  combo: ['#07172f', '#0f2f58', '#174c80', '#2f8fcf', '#ffb23c', '#ffd35c', '#fff0b8', '#ffffff'],
  comboMax: ['#2a1405', '#5c3008', '#9a5a0e', '#d48e18', '#f5b92c', '#ffde5e', '#fff4bc', '#ffffff'],
  confetti: ['#5fbcec', '#ffcf4a', '#ffffff', '#ff5a4e', '#38c6b4', '#ff9f43', '#14315c'],
  dissolve: ['#061225', '#0c1f3d', '#14315c', '#5fbcec', '#ffcf4a', '#fff0b8', '#ffffff', '#ffffff'],
};

export class PixelFX {
  constructor(worldCanvas, transitionCanvas) {
    this.worldCanvas = worldCanvas;
    this.screenCanvas = transitionCanvas;
    worldCanvas.width = FX_W;
    worldCanvas.height = FX_H;
    transitionCanvas.width = SW;
    transitionCanvas.height = SH;
    this.wctx = worldCanvas.getContext('2d');
    this.sctx = transitionCanvas.getContext('2d');

    this.frame = createFrame(FX_W, FX_H);
    this.drawFrame = createFrame(FX_W, FX_H);
    this.img = this.wctx.createImageData(FX_W, FX_H);
    this.sframe = createFrame(SW, SH);
    this.simg = this.sctx.createImageData(SW, SH);

    this.worldFx = [];
    this.screenFx = null;
    this.dirtyWorld = false;
    this.dirtyScreen = false;
    this.enabled = true;
  }

  /** Coordinates are in the 480x270 gameplay overlay space. */
  spawn(kind, x, y, opts = {}) {
    if (!this.enabled) return null;
    const ox = clamp(x, -24, FX_W + 24);
    const oy = clamp(y, -16, FX_H + 20);
    let fx;
    if (kind === 'collect') {
      fx = createFx(collectBurst, {
        x: ox,
        y: oy + 10,
        palette: PALETTES[opts.pickupKind === 'mate' ? 'mate' : opts.pickupKind === 'key' ? 'key' : 'medialuna'],
        seed: opts.seed ?? 3,
      });
    } else if (kind === 'crit') {
      fx = createFx(critHit, {
        x: ox - 16,
        y: oy + 20,
        palette: PALETTES.hit,
        seed: opts.seed ?? 4,
        aim: opts.flip ? 0.4 : -0.2,
      });
    } else if (kind === 'hit') {
      fx = createFx(hitSpark, {
        x: ox - 14,
        y: oy + 12,
        palette: PALETTES.bird,
        seed: opts.seed ?? 5,
        flip: opts.flip ?? false,
      });
    } else if (kind === 'combo') {
      fx = createFx(comboCounter, {
        x: FX_W / 2,
        y: 72,
        palette: (opts.count ?? 2) >= 5 ? PALETTES.comboMax : PALETTES.combo,
        count: opts.count ?? 2,
        label: opts.label ?? 'COMBO',
        seed: opts.seed ?? 6,
      });
    } else if (kind === 'confetti') {
      fx = createFx(confetti, { x: FX_W / 2, y: FX_H - 6, palette: PALETTES.confetti, seed: opts.seed ?? 11 });
    } else {
      return null;
    }
    this.worldFx.push(fx);
    return fx;
  }

  /** Full-screen pixel dissolve, timed to cover the stage switch. */
  transition(seed = 1) {
    if (!this.enabled) return;
    this.screenFx = createFx(pixelDissolve, { x: 0, y: 0, color: '#071224', palette: PALETTES.dissolve, seed });
  }

  clear() {
    this.worldFx = [];
    this.screenFx = null;
    this.wctx.clearRect(0, 0, FX_W, FX_H);
    this.sctx.clearRect(0, 0, SW, SH);
    this.dirtyWorld = false;
    this.dirtyScreen = false;
  }

  update(dt) {
    // gameplay bursts
    if (this.worldFx.length) {
      clearFrame(this.drawFrame);
      for (let i = this.worldFx.length - 1; i >= 0; i--) {
        const fx = this.worldFx[i];
        fx.update(dt);
        if (fx.done()) {
          this.worldFx.splice(i, 1);
          continue;
        }
        fx.draw(this.drawFrame, 'front');
      }
      if (this.worldFx.length) {
        composite(this.drawFrame, this.img.data, null);
        this.wctx.putImageData(this.img, 0, 0);
        this.dirtyWorld = true;
      } else if (this.dirtyWorld) {
        this.wctx.clearRect(0, 0, FX_W, FX_H);
        this.dirtyWorld = false;
      }
    }
    // full-screen transition layer (320x180, exactly like pixelfx's screen effects expect)
    if (this.screenFx) {
      this.screenFx.update(dt);
      if (this.screenFx.done()) {
        this.screenFx = null;
        this.sctx.clearRect(0, 0, SW, SH);
        this.dirtyScreen = false;
      } else {
        clearFrame(this.sframe);
        this.screenFx.draw(this.sframe, 'front');
        composite(this.sframe, this.simg.data, null);
        this.sctx.putImageData(this.simg, 0, 0);
        this.dirtyScreen = true;
      }
    }
  }
}
