import { COMBO } from "../core/Constants";

export interface ComboState {
  kills: number;
  multiplier: number;
  remainingMs: number;
  progress: number;
}

function resolveTierIndex(kills: number): number {
  let idx = 0;
  for (let i = 0; i < COMBO.TIERS.length; i++) {
    if (kills >= COMBO.TIERS[i]!.minKills) {
      idx = i;
    }
  }
  return idx;
}

/**
 * Pure Racha state machine: builds credit multipliers from chained kills,
 * extends the active window on Esquive al Límite, drops one tier on Shield-only
 * hits, and resets completely when HP is reduced.
 */
export class ComboTracker {
  private kills: number = 0;
  private expiresAtMs: number = -Infinity;

  public getState(nowMs: number): ComboState {
    this.expireIfNeeded(nowMs);
    const tierIndex = resolveTierIndex(this.kills);
    const multiplier = COMBO.TIERS[tierIndex]!.multiplier;
    const remainingMs =
      this.kills > 0 ? Math.max(0, this.expiresAtMs - nowMs) : 0;
    return {
      kills: this.kills,
      multiplier,
      remainingMs,
      progress: Math.max(0, Math.min(1, remainingMs / COMBO.WINDOW_MS)),
    };
  }

  public onKill(nowMs: number): ComboState {
    this.expireIfNeeded(nowMs);
    this.kills += 1;
    this.expiresAtMs = nowMs + COMBO.WINDOW_MS;
    return this.getState(nowMs);
  }

  public onNearMiss(
    nowMs: number,
    extendMs: number = COMBO.NEAR_MISS_EXTEND_MS,
  ): ComboState {
    this.expireIfNeeded(nowMs);
    if (this.kills > 0) {
      this.expiresAtMs = Math.min(
        nowMs + COMBO.WINDOW_MS,
        this.expiresAtMs + extendMs,
      );
    }
    return this.getState(nowMs);
  }

  public onPlayerDamaged(
    hpLost: number,
    shieldAbsorbed: number,
    nowMs: number,
  ): ComboState {
    this.expireIfNeeded(nowMs);
    if (hpLost > 0) {
      this.reset();
      return this.getState(nowMs);
    }

    if (shieldAbsorbed > 0 && this.kills > 0) {
      const currentTier = resolveTierIndex(this.kills);
      if (currentTier <= 1) {
        this.reset();
      } else {
        this.kills = COMBO.TIERS[currentTier - 1]!.minKills;
      }
    }
    return this.getState(nowMs);
  }

  public reset(): void {
    this.kills = 0;
    this.expiresAtMs = -Infinity;
  }

  private expireIfNeeded(nowMs: number): void {
    if (this.kills > 0 && nowMs >= this.expiresAtMs) {
      this.kills = 0;
      this.expiresAtMs = -Infinity;
    }
  }
}
