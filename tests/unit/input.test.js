import { describe, expect, it } from 'vitest';
import { emptyActions, actionsFromKeys, displayKeyFor, KEY_BINDINGS } from '../../src/game/input.js';

describe('input mapping', () => {
  it('starts with every action released', () => {
    expect(emptyActions()).toEqual({ left: false, right: false, up: false, down: false, action: false });
  });

  it('maps arrows and WASD to movement/jump/duck', () => {
    expect(actionsFromKeys(['ArrowLeft'])).toMatchObject({ left: true, right: false });
    expect(actionsFromKeys(['KeyD'])).toMatchObject({ right: true, left: false });
    expect(actionsFromKeys(['ArrowUp']).up).toBe(true);
    expect(actionsFromKeys(['KeyW']).up).toBe(true);
    expect(actionsFromKeys(['Space']).up).toBe(true);
    expect(actionsFromKeys(['ArrowDown']).down).toBe(true);
    expect(actionsFromKeys(['KeyS']).down).toBe(true);
  });

  it('maps action keys and ignores unknown keys', () => {
    expect(actionsFromKeys(['KeyE']).action).toBe(true);
    expect(actionsFromKeys(['KeyJ']).action).toBe(true);
    expect(actionsFromKeys(['KeyX']).action).toBe(true);
    expect(actionsFromKeys(['KeyZ', 'F13'])).toEqual(emptyActions());
  });

  it('combines held keys', () => {
    const a = actionsFromKeys(new Set(['ArrowLeft', 'Space', 'KeyE']));
    expect(a).toEqual({ left: true, right: false, up: true, down: false, action: true });
  });

  it('exposes display labels for the controls legend', () => {
    expect(KEY_BINDINGS.length).toBeGreaterThanOrEqual(4);
    expect(displayKeyFor('left')).toMatch(/A|←/);
    expect(displayKeyFor('jump')).toMatch(/Espacio|W|↑/i);
    expect(displayKeyFor('action')).toMatch(/E/);
  });
});
