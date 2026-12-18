// Keyboard, touch and gamepad mapping. Pure mapping helpers are exported for tests.

export const KEY_BINDINGS = [
  { id: 'left', label: '← / A', keys: ['ArrowLeft', 'KeyA'] },
  { id: 'right', label: '→ / D', keys: ['ArrowRight', 'KeyD'] },
  { id: 'jump', label: 'Espacio / W / ↑', keys: ['Space', 'KeyW', 'ArrowUp'] },
  { id: 'duck', label: '↓ / S', keys: ['ArrowDown', 'KeyS'] },
  { id: 'action', label: 'E / J / X', keys: ['KeyE', 'KeyJ', 'KeyX'] },
  { id: 'strap', label: 'C', keys: ['KeyC'] },
];

const ACTION_BY_KEY = new Map();
for (const binding of KEY_BINDINGS) for (const code of binding.keys) ACTION_BY_KEY.set(code, binding.id);

export function emptyActions() {
  return { left: false, right: false, up: false, down: false, action: false, strap: false };
}

/** Maps a set/array of KeyboardEvent.code values into the simulation action shape. */
export function actionsFromKeys(keys) {
  const actions = emptyActions();
  const iterable = keys instanceof Set || Array.isArray(keys) ? keys : [];
  for (const code of iterable) {
    const id = ACTION_BY_KEY.get(code);
    if (!id) continue;
    if (id === 'jump') actions.up = true;
    else if (id === 'duck') actions.down = true;
    else actions[id] = true;
  }
  return actions;
}

export function displayKeyFor(action) {
  if (action === 'jump') return 'Espacio';
  if (action === 'up') return 'Espacio / W / ↑';
  if (action === 'down' || action === 'duck') return 'S / ↓';
  if (action === 'action') return 'E';
  if (action === 'strap') return 'C';
  return KEY_BINDINGS.find((b) => b.id === action)?.label ?? '';
}

export const GAME_KEYS = new Set(KEY_BINDINGS.flatMap((b) => b.keys));

/** Collects live input from the keyboard, on-screen touch buttons and a standard gamepad. */
export class InputController {
  constructor(target = typeof window !== 'undefined' ? window : null) {
    this.target = target;
    this.keys = new Set();
    this.touch = emptyActions();
    this.enabled = true;
    this.onAny = null;
    this.onPress = null;
    this._down = (e) => {
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (this.onAny) this.onAny(e);
      if (this.onPress) this.onPress(e);
    };
    this._up = (e) => {
      this.keys.delete(e.code);
      if (this.onPress) this.onPress(e);
    };
    this._blur = () => this.reset();
    this._visibility = () => {
      if (typeof document !== 'undefined' && document.hidden) this.reset();
    };
    if (target) {
      target.addEventListener('keydown', this._down);
      target.addEventListener('keyup', this._up);
      target.addEventListener('blur', this._blur);
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._visibility);
  }

  setTouch(action, pressed) {
    const id = action === 'jump' ? 'up' : action === 'duck' ? 'down' : action;
    if (id in this.touch) this.touch[id] = Boolean(pressed);
  }

  reset() {
    this.keys.clear();
    this.touch = emptyActions();
  }

  /** Call once per rendered frame; merges keyboard, touch and gamepad state. */
  poll() {
    const actions = actionsFromKeys(this.keys);
    for (const key of Object.keys(actions)) actions[key] = actions[key] || this.touch[key];
    // Touch and gamepad keep a single context-sensitive button: it can still grab straps.
    actions.strap = actions.strap || this.touch.action;
    const pad = this._gamepad();
    if (pad) {
      for (const key of Object.keys(actions)) actions[key] = actions[key] || pad[key];
      actions.strap = actions.strap || pad.action;
    }
    return actions;
  }

  _gamepad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const ax = pad.axes?.[0] ?? 0;
      const ay = pad.axes?.[1] ?? 0;
      const b = (i) => Boolean(pad.buttons?.[i]?.pressed);
      return {
        left: ax < -0.35 || b(14),
        right: ax > 0.35 || b(15),
        up: b(0) || b(12),
        down: ay > 0.45 || b(13) || b(1),
        action: b(2) || b(3) || b(7),
      };
    }
    return null;
  }

  destroy() {
    if (this.target) {
      this.target.removeEventListener('keydown', this._down);
      this.target.removeEventListener('keyup', this._up);
      this.target.removeEventListener('blur', this._blur);
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._visibility);
  }
}
