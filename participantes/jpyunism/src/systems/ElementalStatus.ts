import { ELEMENTAL } from "../core/Constants";
import type { WeaponId } from "../weapons/Weapon";

export type WeaponElementalRole = "burn" | "shock" | "detonator";

export interface ArcChainCandidate {
  isAlive: boolean;
  x: number;
  y: number;
}

/** Classifies each weapon's role in elemental primer/detonator combos. */
export function getWeaponElementalRole(weaponId: WeaponId): WeaponElementalRole {
  if (weaponId === "Flamethrower") {
    return "burn";
  }
  if (weaponId === "ElectricBeam") {
    return "shock";
  }
  return "detonator";
}

/**
 * Selects up to `maxTargets` living candidates within `radiusPx` of
 * `(originX, originY)`, sorted closest-first and excluding `primaryEnemy`.
 */
export function selectArcChainTargets<T extends ArcChainCandidate>(
  originX: number,
  originY: number,
  primaryEnemy: T,
  candidates: readonly T[],
  maxTargets: number = ELEMENTAL.ARC_CHAIN_MAX_TARGETS,
  radiusPx: number = ELEMENTAL.ARC_CHAIN_RADIUS_PX,
): T[] {
  const maxDistSq = radiusPx * radiusPx;
  const eligible: Array<{ candidate: T; distSq: number }> = [];

  for (const candidate of candidates) {
    if (candidate === primaryEnemy || !candidate.isAlive) {
      continue;
    }
    const dx = candidate.x - originX;
    const dy = candidate.y - originY;
    const distSq = dx * dx + dy * dy;
    if (distSq <= maxDistSq) {
      eligible.push({ candidate, distSq });
    }
  }

  eligible.sort((a, b) => a.distSq - b.distSq);
  return eligible.slice(0, Math.max(0, maxTargets)).map((entry) => entry.candidate);
}

/**
 * Per-enemy elemental status state machine tracking Quemadura, Electrificado,
 * and anti-loop internal cooldowns for Combustión and Arco en Cadena.
 */
export class ElementalStatus {
  private burnUntilMs: number = -Infinity;
  private nextBurnTickAtMs: number = -Infinity;
  private burnTickDamage: number = ELEMENTAL.BURN_TICK_DAMAGE;
  private shockUntilMs: number = -Infinity;
  private nextCombustionReadyAtMs: number = -Infinity;
  private nextArcChainReadyAtMs: number = -Infinity;

  public applyBurn(
    nowMs: number,
    tickDamage: number = ELEMENTAL.BURN_TICK_DAMAGE,
    durationMultiplier: number = 1,
  ): void {
    const clampedTick = Math.max(1, tickDamage);
    if (!this.isBurning(nowMs)) {
      this.nextBurnTickAtMs = nowMs + ELEMENTAL.BURN_TICK_INTERVAL_MS;
      this.burnTickDamage = clampedTick;
    } else {
      this.burnTickDamage = Math.max(this.burnTickDamage, clampedTick);
    }
    this.burnUntilMs = Math.max(
      this.burnUntilMs,
      nowMs + Math.round(ELEMENTAL.BURN_DURATION_MS * Math.max(0.5, durationMultiplier)),
    );
  }

  public applyShock(nowMs: number, durationMultiplier: number = 1): void {
    this.shockUntilMs = Math.max(
      this.shockUntilMs,
      nowMs + Math.round(ELEMENTAL.SHOCK_DURATION_MS * Math.max(0.5, durationMultiplier)),
    );
  }

  public isBurning(nowMs: number): boolean {
    return nowMs < this.burnUntilMs;
  }

  public isElectrified(nowMs: number): boolean {
    return nowMs < this.shockUntilMs;
  }

  public getDamageTakenMultiplier(nowMs: number): number {
    return this.isElectrified(nowMs)
      ? 1 + ELEMENTAL.SHOCK_VULNERABILITY_BONUS
      : 1;
  }

  public scaleDamageForStatus(amount: number, nowMs: number): number {
    return (
      Math.round(amount * this.getDamageTakenMultiplier(nowMs) * 100) / 100
    );
  }

  /** Consumes any due Quemadura DoT ticks up to expiry and returns total damage. */
  public consumeBurnDamage(nowMs: number): number {
    if (
      !Number.isFinite(this.burnUntilMs) ||
      !Number.isFinite(this.nextBurnTickAtMs)
    ) {
      return 0;
    }

    const capTime = Math.min(nowMs, this.burnUntilMs);
    let total = 0;
    while (this.nextBurnTickAtMs <= capTime) {
      total += this.burnTickDamage;
      this.nextBurnTickAtMs += ELEMENTAL.BURN_TICK_INTERVAL_MS;
    }

    if (nowMs >= this.burnUntilMs && this.nextBurnTickAtMs > this.burnUntilMs) {
      this.burnUntilMs = -Infinity;
      this.nextBurnTickAtMs = -Infinity;
    }
    return total;
  }

  public tryTriggerCombustion(nowMs: number): boolean {
    if (!this.isBurning(nowMs) || nowMs < this.nextCombustionReadyAtMs) {
      return false;
    }
    this.nextCombustionReadyAtMs = nowMs + ELEMENTAL.COMBUSTION_COOLDOWN_MS;
    return true;
  }

  public tryTriggerArcChain(nowMs: number): boolean {
    if (!this.isElectrified(nowMs) || nowMs < this.nextArcChainReadyAtMs) {
      return false;
    }
    this.nextArcChainReadyAtMs = nowMs + ELEMENTAL.ARC_CHAIN_COOLDOWN_MS;
    return true;
  }

  public reset(): void {
    this.burnUntilMs = -Infinity;
    this.nextBurnTickAtMs = -Infinity;
    this.burnTickDamage = ELEMENTAL.BURN_TICK_DAMAGE;
    this.shockUntilMs = -Infinity;
    this.nextCombustionReadyAtMs = -Infinity;
    this.nextArcChainReadyAtMs = -Infinity;
  }
}
