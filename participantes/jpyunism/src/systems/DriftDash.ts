import { DRIFT, INPUT } from "../core/Constants";
import type { Vec2 } from "../core/InputVector";

export interface ThreatFootprint {
  x: number;
  y: number;
  radius?: number;
}

export interface NearMissOutcome {
  triggered: boolean;
  cooldownRefundMs: number;
  shieldGain: number;
  comboExtendMs: number;
}

const NO_NEAR_MISS: NearMissOutcome = {
  triggered: false,
  cooldownRefundMs: 0,
  shieldGain: 0,
  comboExtendMs: 0,
};

/**
 * Resolves the unit impulse vector for a Drift Dash from current movement or,
 * if stationary, the player's last aim direction.
 */
export function resolveDriftDirection(
  movement: Vec2,
  lastAimDirection: Vec2,
): Vec2 {
  const moveMag = Math.hypot(movement.x, movement.y);
  if (moveMag > 0.0001) {
    return { x: movement.x / moveMag, y: movement.y / moveMag };
  }
  const aimMag = Math.hypot(lastAimDirection.x, lastAimDirection.y);
  if (aimMag > 0.0001) {
    return { x: lastAimDirection.x / aimMag, y: lastAimDirection.y / aimMag };
  }
  return { x: 1, y: 0 };
}

/**
 * Pure state machine governing Drift Dash timing, input buffering, i-frames,
 * cooldown tracking, and Near-Miss (Esquive al Límite) evaluation.
 */
export class DriftDash {
  public cooldownMultiplier: number = 1;
  public direction: Vec2 = { x: 1, y: 0 };
  public totalActivations: number = 0;
  public nearMissCount: number = 0;

  private activeUntilMs: number = -Infinity;
  private invulnerableUntilMs: number = -Infinity;
  private cooldownUntilMs: number = -Infinity;
  private lastCooldownDurationMs: number = DRIFT.COOLDOWN_MS;
  private bufferedUntilMs: number = -Infinity;
  private nearMissUsedThisDash: boolean = false;

  public isActive(nowMs: number): boolean {
    return nowMs < this.activeUntilMs;
  }

  public isInvulnerable(nowMs: number): boolean {
    return nowMs < this.invulnerableUntilMs;
  }

  public getCooldownRemainingMs(nowMs: number): number {
    return Math.max(0, this.cooldownUntilMs - nowMs);
  }

  public getCooldownProgress(nowMs: number): number {
    const remaining = this.getCooldownRemainingMs(nowMs);
    if (remaining <= 0) {
      return 1;
    }
    return Math.max(
      0,
      Math.min(1, 1 - remaining / Math.max(1, this.lastCooldownDurationMs)),
    );
  }

  public requestDash(
    nowMs: number,
    movement: Vec2,
    lastAimDirection: Vec2,
  ): boolean {
    if (this.isActive(nowMs)) {
      return false;
    }
    if (nowMs < this.cooldownUntilMs) {
      this.bufferedUntilMs = nowMs + INPUT.DRIFT_BUFFER_MS;
      return false;
    }
    this.activate(nowMs, movement, lastAimDirection);
    return true;
  }

  /**
   * Buffers a dash request so the next frame's update resolves its direction
   * from that frame's fresh movement input (e.g. pressing a movement key and
   * dash within the same frame still dashes in the movement direction).
   */
  public queueRequest(nowMs: number): boolean {
    if (this.isActive(nowMs)) {
      return false;
    }
    this.bufferedUntilMs = Math.max(
      this.bufferedUntilMs,
      nowMs + INPUT.DRIFT_BUFFER_MS,
    );
    return nowMs >= this.cooldownUntilMs;
  }

  public tryConsumeBuffered(
    nowMs: number,
    movement: Vec2,
    lastAimDirection: Vec2,
  ): boolean {
    if (
      this.isActive(nowMs) ||
      nowMs < this.cooldownUntilMs ||
      nowMs > this.bufferedUntilMs
    ) {
      return false;
    }
    this.activate(nowMs, movement, lastAimDirection);
    return true;
  }

  public getDashVelocity(nowMs: number): Vec2 | null {
    if (!this.isActive(nowMs)) {
      return null;
    }
    return {
      x: this.direction.x * DRIFT.SPEED_PX_S,
      y: this.direction.y * DRIFT.SPEED_PX_S,
    };
  }

  public tryTriggerNearMiss(
    nowMs: number,
    playerX: number,
    playerY: number,
    threats: readonly ThreatFootprint[],
  ): NearMissOutcome {
    if (!this.isActive(nowMs) || this.nearMissUsedThisDash) {
      return NO_NEAR_MISS;
    }

    for (const threat of threats) {
      const limit = DRIFT.NEAR_MISS_RADIUS_PX + (threat.radius ?? 0);
      const dx = threat.x - playerX;
      const dy = threat.y - playerY;
      if (dx * dx + dy * dy <= limit * limit) {
        this.nearMissUsedThisDash = true;
        this.nearMissCount += 1;
        this.cooldownUntilMs = Math.max(
          nowMs,
          this.cooldownUntilMs - DRIFT.NEAR_MISS_CD_REFUND_MS,
        );
        return {
          triggered: true,
          cooldownRefundMs: DRIFT.NEAR_MISS_CD_REFUND_MS,
          shieldGain: DRIFT.NEAR_MISS_SHIELD_GAIN,
          comboExtendMs: DRIFT.NEAR_MISS_COMBO_EXTEND_MS,
        };
      }
    }

    return NO_NEAR_MISS;
  }

  public reset(): void {
    this.cooldownMultiplier = 1;
    this.direction = { x: 1, y: 0 };
    this.totalActivations = 0;
    this.nearMissCount = 0;
    this.activeUntilMs = -Infinity;
    this.invulnerableUntilMs = -Infinity;
    this.cooldownUntilMs = -Infinity;
    this.lastCooldownDurationMs = DRIFT.COOLDOWN_MS;
    this.bufferedUntilMs = -Infinity;
    this.nearMissUsedThisDash = false;
  }

  private activate(
    nowMs: number,
    movement: Vec2,
    lastAimDirection: Vec2,
  ): void {
    this.direction = resolveDriftDirection(movement, lastAimDirection);
    this.activeUntilMs = nowMs + DRIFT.DURATION_MS;
    this.invulnerableUntilMs = nowMs + DRIFT.IFRAMES_MS;
    this.lastCooldownDurationMs = Math.max(
      1,
      Math.round(DRIFT.COOLDOWN_MS * this.cooldownMultiplier),
    );
    this.cooldownUntilMs = nowMs + this.lastCooldownDurationMs;
    this.bufferedUntilMs = -Infinity;
    this.nearMissUsedThisDash = false;
    this.totalActivations += 1;
  }
}
