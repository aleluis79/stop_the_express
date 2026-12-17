// Pure math for the moving-train illusion: the train stays in its own coordinate frame while
// periodic scenery layers wrap around the camera and slide in +x as `travel` accumulates.
// Screen +x points right, so +travel makes the landscape rush rightward past the train, exactly
// as it should when the locomotive (on the -x side) pulls the train forward.
import { TRAIN_SPEED } from '../game/constants.js';

export const TRAVEL_SPEED = Object.freeze({
  attract: 12.5, // menu / attract loop
  playing: TRAIN_SPEED, // gameplay and stage transitions (single source of truth with the sim)
  gameover: 3.0, // the express slowly escapes while the card shows
  stopped: 0.0, // brakes pulled in Mar del Plata
});

/** Positive modulo, always in [0, period). */
export function wrap(value, period) {
  if (!(Number(period) > 0)) return 0;
  const p = Number(period);
  return ((value % p) + p) % p;
}

/** Number of tile copies needed so the layer always covers [camX-halfSpan, camX+halfSpan]. */
export function copiesForLayer(period, halfSpan) {
  return Math.max(2, Math.ceil(2 + (2 * halfSpan) / period));
}

/**
 * World x for a periodic layer's group so its tiles stay centred around the camera while the
 * scenery travels. `group.position.x` moves +x with `travel`; when it wraps back by `period`
 * the layout is identical, so there is no visible jump.
 */
export function layerOrigin(camX, travel, period, halfSpan) {
  return camX - halfSpan - wrap(camX - halfSpan - travel, period);
}

/** Target world speed for a simulation status. */
export function trainSpeedFor(status) {
  if (status === 'playing' || status === 'transition') return TRAVEL_SPEED.playing;
  if (status === 'won') return TRAVEL_SPEED.stopped;
  if (status === 'gameover') return TRAVEL_SPEED.gameover;
  return TRAVEL_SPEED.attract;
}
