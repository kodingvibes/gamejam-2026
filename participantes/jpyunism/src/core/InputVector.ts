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

/** Keep the last aim direction when the current input is neutral. */
export function resolveAim(
  pointer: Vec2,
  rightStick: Vec2,
  previous: Vec2,
  mobile: boolean,
): Vec2 {
  const current = mobile ? rightStick : pointer;
  if (magnitude(current) > 0) {
    return normalized(current);
  }
  if (magnitude(previous) > 0) {
    return normalized(previous);
  }
  return { ...RIGHT };
}
