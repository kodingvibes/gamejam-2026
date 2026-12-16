import { LOS, REBOUND } from "../core/Constants";
import { hasLineOfSight, type Aabb } from "./LineOfSight";

export interface RicochetCandidate {
  x: number;
  y: number;
  isAlive: boolean;
}

/**
 * Records a target hit once per projectile pass.
 * Returns true if this is the first hit on `target`, false if already hit.
 */
export function registerProjectileHit<T extends object>(
  hitSet: Set<T>,
  target: T,
): boolean {
  if (hitSet.has(target)) {
    return false;
  }
  hitSet.add(target);
  return true;
}

/**
 * Selects the nearest living, unhit candidate within `seekRadiusPx`.
 * When `blockers` are supplied, only targets with clear line of sight qualify.
 */
export function findSmartRicochetTarget<T extends object & RicochetCandidate>(
  fromX: number,
  fromY: number,
  candidates: readonly T[],
  excluded: ReadonlySet<object>,
  seekRadiusPx: number,
  blockers?: readonly Aabb[],
): T | null {
  let best: T | null = null;
  let bestDistSq = seekRadiusPx * seekRadiusPx;

  for (const candidate of candidates) {
    if (!candidate.isAlive || excluded.has(candidate)) {
      continue;
    }
    const dx = candidate.x - fromX;
    const dy = candidate.y - fromY;
    const distSq = dx * dx + dy * dy;
    if (distSq > bestDistSq) {
      continue;
    }
    if (
      blockers &&
      !hasLineOfSight(
        fromX,
        fromY,
        candidate.x,
        candidate.y,
        blockers,
        LOS.PROJECTILE_MARGIN_PX,
      )
    ) {
      continue;
    }
    bestDistSq = distSq;
    best = candidate;
  }

  return best;
}

/** Builds a velocity vector from `from` toward `to` with magnitude `speed`. */
export function computeVelocityToward(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  speed: number,
): { vx: number; vy: number } {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) {
    return { vx: speed, vy: 0 };
  }
  return {
    vx: (dx / dist) * speed,
    vy: (dy / dist) * speed,
  };
}

/**
 * Computes geometric reflection and safe outside placement when a projectile
 * overlaps an obstacle AABB. Reflects only along the shallowest impact axis.
 */
export function reflectOffAabb(
  px: number,
  py: number,
  radius: number,
  vx: number,
  vy: number,
  rect: Aabb,
  separationBufferPx: number = REBOUND.WALL_SEPARATION_PX,
): { x: number; y: number; vx: number; vy: number } {
  const left = rect.x - radius;
  const right = rect.x + rect.w + radius;
  const top = rect.y - radius;
  const bottom = rect.y + rect.h + radius;

  const penX =
    vx > 0
      ? Math.max(0, px - left)
      : vx < 0
        ? Math.max(0, right - px)
        : Number.POSITIVE_INFINITY;
  const penY =
    vy > 0
      ? Math.max(0, py - top)
      : vy < 0
        ? Math.max(0, bottom - py)
        : Number.POSITIVE_INFINITY;

  if (penX <= penY && vx !== 0) {
    const x =
      vx > 0
        ? rect.x - radius - separationBufferPx
        : rect.x + rect.w + radius + separationBufferPx;
    return { x, y: py, vx: -vx, vy };
  }

  if (vy !== 0) {
    const y =
      vy > 0
        ? rect.y - radius - separationBufferPx
        : rect.y + rect.h + radius + separationBufferPx;
    return { x: px, y, vx, vy: -vy };
  }

  return { x: px, y: py, vx: -vx, vy: -vy };
}
