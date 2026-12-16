import { STEERING } from "../core/Constants";
import type { Aabb } from "./LineOfSight";

export interface SteeringPoint {
  x: number;
  y: number;
}

export interface SteeringVector {
  vx: number;
  vy: number;
}

/**
 * Boids-style soft separation preventing hostiles from collapsing onto one
 * pixel. Exact overlaps resolve deterministically via neighbor list order.
 */
export function computeSeparationOffset(
  self: SteeringPoint,
  neighbors: readonly SteeringPoint[],
  radiusPx: number = STEERING.SEPARATION_RADIUS_PX,
  maxSpeed: number = STEERING.SEPARATION_MAX_SPEED,
): SteeringVector {
  const radiusSq = radiusPx * radiusPx;
  const selfIndex = neighbors.indexOf(self);
  let pushX = 0;
  let pushY = 0;

  for (let i = 0; i < neighbors.length; i++) {
    const other = neighbors[i];
    if (!other || other === self) {
      continue;
    }
    const dx = self.x - other.x;
    const dy = self.y - other.y;
    const distSq = dx * dx + dy * dy;
    if (distSq >= radiusSq) {
      continue;
    }
    if (distSq < 0.0001) {
      const sign = selfIndex >= 0 && i > selfIndex ? -1 : 1;
      pushX += sign;
      continue;
    }
    const dist = Math.sqrt(distSq);
    const weight = (radiusPx - dist) / radiusPx;
    pushX += (dx / dist) * weight;
    pushY += (dy / dist) * weight;
  }

  const mag = Math.hypot(pushX, pushY);
  if (mag < 0.0001 || !Number.isFinite(mag)) {
    return { vx: 0, vy: 0 };
  }
  const clamped = Math.min(maxSpeed, maxSpeed * Math.min(1, mag));
  return {
    vx: (pushX / mag) * clamped,
    vy: (pushY / mag) * clamped,
  };
}

/**
 * Adds a gentle tangential slide vector when approaching or touching a Pillar so
 * Chasers and Tanks steer around obstacles cleanly rather than getting pinned.
 */
export function computePillarSlideOffset(
  x: number,
  y: number,
  vx: number,
  vy: number,
  pillarAabbs: readonly Aabb[],
  clearancePx: number = STEERING.PILLAR_SLIDE_CLEARANCE_PX,
): SteeringVector {
  const speed = Math.hypot(vx, vy);
  if (speed < 1 || !Number.isFinite(speed) || pillarAabbs.length === 0) {
    return { vx: 0, vy: 0 };
  }

  for (const pillar of pillarAabbs) {
    const cx = pillar.x + pillar.w / 2;
    const cy = pillar.y + pillar.h / 2;
    const halfW = pillar.w / 2 + clearancePx;
    const halfH = pillar.h / 2 + clearancePx;
    const dx = x - cx;
    const dy = y - cy;
    if (Math.abs(dx) > halfW || Math.abs(dy) > halfH) {
      continue;
    }

    const penX = halfW - Math.abs(dx);
    const penY = halfH - Math.abs(dy);
    const nx = penX < penY ? Math.sign(dx || -vx || 1) : 0;
    const ny = penX < penY ? 0 : Math.sign(dy || -vy || 1);

    // Only apply slide if velocity is pushing into the pillar face.
    if (vx * nx + vy * ny >= 0) {
      continue;
    }

    // Two candidate tangents (±90° to normal); pick whichever aligns with desired velocity (or cross-center offset).
    const tx1 = -ny;
    const ty1 = nx;
    const tx2 = ny;
    const ty2 = -nx;
    const score1 = vx * tx1 + vy * ty1;
    const score2 = vx * tx2 + vy * ty2;
    let tx = tx1;
    let ty = ty1;
    if (Math.abs(score1 - score2) < 1e-3) {
      const bias = (-dy * ny + dx * nx) >= 0 ? 1 : -1;
      tx = tx1 * bias;
      ty = ty1 * bias;
    } else if (score2 > score1) {
      tx = tx2;
      ty = ty2;
    }

    const slideSpeed = speed * STEERING.PILLAR_SLIDE_SPEED_RATIO;
    return {
      vx: tx * slideSpeed,
      vy: ty * slideSpeed,
    };
  }

  return { vx: 0, vy: 0 };
}
