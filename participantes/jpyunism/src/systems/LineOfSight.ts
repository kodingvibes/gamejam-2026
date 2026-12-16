import { ENEMY, LOS } from "../core/Constants";

/** Axis-aligned bounding box in world coordinates. */
export interface Aabb {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Liang-Barsky segment vs. AABB intersection check.
 * Supports horizontal, vertical, diagonal, and interior-endpoint segments.
 */
export function segmentIntersectsAabb(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: Aabb,
  inflatePx: number = 0,
): boolean {
  const minX = rect.x - inflatePx;
  const maxX = rect.x + rect.w + inflatePx;
  const minY = rect.y - inflatePx;
  const maxY = rect.y + rect.h + inflatePx;

  const dx = x2 - x1;
  const dy = y2 - y1;

  let t0 = 0;
  let t1 = 1;

  const p = [-dx, dx, -dy, dy];
  const q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];

  for (let i = 0; i < 4; i++) {
    const pi = p[i];
    const qi = q[i];
    if (pi === 0) {
      if (qi < 0) return false;
      continue;
    }
    const r = qi / pi;
    if (pi < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
  }

  return t0 <= t1;
}

/**
 * Returns true when no blocking AABB intersects the segment between two points.
 */
export function hasLineOfSight(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  blockers: readonly Aabb[],
  marginPx: number = LOS.PROJECTILE_MARGIN_PX,
): boolean {
  for (const rect of blockers) {
    if (segmentIntersectsAabb(fromX, fromY, toX, toY, rect, marginPx)) {
      return false;
    }
  }
  return true;
}

/**
 * Computes a tangential strafe velocity around a blocking obstacle, keeping a
 * gentle radial bias toward the shooter's preferred engagement distance.
 */
export function computeBlockedStrafeVelocity(
  shooterX: number,
  shooterY: number,
  playerX: number,
  playerY: number,
  speed: number,
  strafeSign: 1 | -1,
  preferredDistance: number = ENEMY.SHOOTER_PREFERRED_DISTANCE,
): { vx: number; vy: number } {
  const dx = playerX - shooterX;
  const dy = playerY - shooterY;
  const dist = Math.hypot(dx, dy);

  if (dist < 0.0001) {
    return { vx: speed * strafeSign, vy: 0 };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const tx = -ny * strafeSign;
  const ty = nx * strafeSign;

  let radialBias = 0;
  if (dist > preferredDistance + 25) {
    radialBias = LOS.STRAFE_RADIAL_GAIN;
  } else if (dist < preferredDistance - 25) {
    radialBias = -LOS.STRAFE_RADIAL_GAIN;
  }

  const rx = tx + nx * radialBias;
  const ry = ty + ny * radialBias;
  const mag = Math.hypot(rx, ry);
  if (mag < 0.0001) {
    return { vx: tx * speed, vy: ty * speed };
  }
  return {
    vx: (rx / mag) * speed,
    vy: (ry / mag) * speed,
  };
}

/**
 * Validates that a circular footprint stays inside the arena interior and clear
 * of every obstacle AABB.
 */
export function isPointClearOfObstacles(
  x: number,
  y: number,
  clearanceRadius: number,
  arenaW: number,
  arenaH: number,
  wallThickness: number,
  obstacles: readonly Aabb[],
): boolean {
  const inset = wallThickness + clearanceRadius;
  if (x < inset || x > arenaW - inset || y < inset || y > arenaH - inset) {
    return false;
  }

  for (const rect of obstacles) {
    const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < clearanceRadius * clearanceRadius) {
      return false;
    }
  }
  return true;
}
