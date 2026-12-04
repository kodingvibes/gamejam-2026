import { ENEMY } from "../core/Constants";

export const SHOOTER_WINDUP_MS = ENEMY.SHOOTER_WINDUP_MS;

export type ShooterAttackState = "idle" | "charging" | "fire";

/**
 * Pure attack windup state for ranged enemies. Charge advances only while the
 * shooter is allowed to attack, and a completed windup reports exactly one
 * fire event before resetting to idle.
 */
export class ShooterAttack {
  private chargeMs: number = 0;

  public get progress(): number {
    return Math.min(1, this.chargeMs / SHOOTER_WINDUP_MS);
  }

  public update(deltaMs: number, canAttack: boolean): ShooterAttackState {
    if (!canAttack) {
      return "idle";
    }

    if (deltaMs > 0) {
      this.chargeMs += deltaMs;
    }

    if (this.chargeMs >= SHOOTER_WINDUP_MS) {
      this.chargeMs = 0;
      return "fire";
    }

    return this.chargeMs > 0 ? "charging" : "idle";
  }

  public cancel(): void {
    this.chargeMs = 0;
  }
}
