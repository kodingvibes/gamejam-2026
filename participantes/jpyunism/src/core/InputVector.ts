import { INPUT } from "./Constants";

export type Vec2 = { x: number; y: number };

const ZERO: Vec2 = { x: 0, y: 0 };
const RIGHT: Vec2 = { x: 1, y: 0 };

function magnitude(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

function normalized(v: Vec2): Vec2 {
  const length = magnitude(v);
  if (length === 0) {
    return { ...ZERO };
  }
  return { x: v.x / length, y: v.y / length };
}

/**
 * Applies a radial deadzone to an analog stick vector and rescales magnitudes
 * past the deadzone smoothly into [0, 1] without clipping diagonals.
 */
export function applyRadialDeadzone(
  stick: Vec2,
  deadzone: number = INPUT.STICK_DEADZONE,
): Vec2 {
  const mag = magnitude(stick);
  if (mag <= deadzone || deadzone >= 1) {
    return { ...ZERO };
  }
  const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
  return {
    x: (stick.x / mag) * scaled,
    y: (stick.y / mag) * scaled,
  };
}

/**
 * Returns true when the right stick is deflected past the auto-fire threshold.
 */
export function shouldAutoFire(
  rightStick: Vec2,
  threshold: number = INPUT.AIM_AUTOFIRE_THRESHOLD,
): boolean {
  return magnitude(rightStick) >= threshold;
}

/** Analog stick wins when engaged; keyboard diagonals normalize to the same speed. */
export function resolveMovement(keyboard: Vec2, analog?: Vec2): Vec2 {
  if (analog && magnitude(analog) > 0) {
    const length = magnitude(analog);
    if (length <= 1) {
      return { x: analog.x, y: analog.y };
    }
    return normalized(analog);
  }
  if (magnitude(keyboard) === 0) {
    return { ...ZERO };
  }
  return normalized(keyboard);
}

/** Keep the last aim direction when the current input is neutral or within stick deadzone. */
export function resolveAim(
  pointer: Vec2,
  rightStick: Vec2,
  previous: Vec2,
  mobile: boolean,
  deadzone: number = INPUT.STICK_DEADZONE,
): Vec2 {
  const current = mobile ? applyRadialDeadzone(rightStick, deadzone) : pointer;
  if (magnitude(current) > 0) {
    return normalized(current);
  }
  if (magnitude(previous) > 0) {
    return normalized(previous);
  }
  return { ...RIGHT };
}
