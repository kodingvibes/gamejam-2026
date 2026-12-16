import { HOT_SWAP } from "../core/Constants";

export interface HotSwapShotModifiers {
  boosted: boolean;
  damageMultiplier: number;
  knockbackMultiplier: number;
}

const UNBOOSTED_SHOT: HotSwapShotModifiers = {
  boosted: false,
  damageMultiplier: 1,
  knockbackMultiplier: 1,
};

/**
 * Pure state machine for tactical weapon relay (Hot-Swap): switching weapons
 * off cooldown grants a short window where the next shot (or 600 ms continuous
 * beam burst) deals bonus damage and knockback.
 */
export class HotSwap {
  private nextReadyAtMs: number = -Infinity;
  private windowExpiresAtMs: number = -Infinity;
  private continuousExpiresAtMs: number = -Infinity;
  private _totalActivations: number = 0;

  public get totalActivations(): number {
    return this._totalActivations;
  }

  public isReady(nowMs: number): boolean {
    return nowMs >= this.nextReadyAtMs;
  }

  public isBuffActive(nowMs: number): boolean {
    return (
      nowMs < this.windowExpiresAtMs || nowMs < this.continuousExpiresAtMs
    );
  }

  public getCooldownRemainingMs(nowMs: number): number {
    if (!Number.isFinite(this.nextReadyAtMs)) {
      return 0;
    }
    return Math.max(0, this.nextReadyAtMs - nowMs);
  }

  public onWeaponSwitched(nowMs: number): boolean {
    if (!this.isReady(nowMs)) {
      this.windowExpiresAtMs = -Infinity;
      this.continuousExpiresAtMs = -Infinity;
      return false;
    }
    this.nextReadyAtMs = nowMs + HOT_SWAP.COOLDOWN_MS;
    this.windowExpiresAtMs = nowMs + HOT_SWAP.WINDOW_MS;
    this.continuousExpiresAtMs = -Infinity;
    this._totalActivations += 1;
    return true;
  }

  public consumeForShot(
    nowMs: number,
    isContinuousWeapon: boolean,
  ): HotSwapShotModifiers {
    if (isContinuousWeapon && nowMs < this.continuousExpiresAtMs) {
      return {
        boosted: true,
        damageMultiplier: 1 + HOT_SWAP.DAMAGE_BONUS,
        knockbackMultiplier: 1 + HOT_SWAP.KNOCKBACK_BONUS,
      };
    }

    if (nowMs < this.windowExpiresAtMs) {
      this.windowExpiresAtMs = -Infinity;
      if (isContinuousWeapon) {
        this.continuousExpiresAtMs = nowMs + HOT_SWAP.CONTINUOUS_DURATION_MS;
      }
      return {
        boosted: true,
        damageMultiplier: 1 + HOT_SWAP.DAMAGE_BONUS,
        knockbackMultiplier: 1 + HOT_SWAP.KNOCKBACK_BONUS,
      };
    }

    return UNBOOSTED_SHOT;
  }

  public reset(): void {
    this.nextReadyAtMs = -Infinity;
    this.windowExpiresAtMs = -Infinity;
    this.continuousExpiresAtMs = -Infinity;
    this._totalActivations = 0;
  }
}
