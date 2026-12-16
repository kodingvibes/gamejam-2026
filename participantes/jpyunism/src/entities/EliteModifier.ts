import { ELITE } from "../core/Constants";

export type EliteKind = "swift" | "burst" | "armored";

export interface EliteSpec {
  kind: EliteKind;
  label: string;
  speedMultiplier: number;
  hpMultiplier: number;
  scale: number;
  knockbackMultiplier: number;
}

export const ELITE_KINDS: readonly EliteKind[] = ["swift", "burst", "armored"];

export function getEliteSpec(kind: EliteKind): EliteSpec {
  switch (kind) {
    case "swift":
      return {
        kind,
        label: "VELOZ",
        speedMultiplier: ELITE.SWIFT_SPEED_MULT,
        hpMultiplier: ELITE.HP_MULTIPLIER,
        scale: ELITE.SCALE,
        knockbackMultiplier: 1,
      };
    case "burst":
      return {
        kind,
        label: "RÁFAGA",
        speedMultiplier: 1,
        hpMultiplier: ELITE.HP_MULTIPLIER,
        scale: ELITE.SCALE,
        knockbackMultiplier: 1,
      };
    case "armored":
      return {
        kind,
        label: "BLINDADO",
        speedMultiplier: 1,
        hpMultiplier: ELITE.HP_MULTIPLIER,
        scale: ELITE.SCALE,
        knockbackMultiplier: ELITE.ARMORED_KNOCKBACK_MULT,
      };
  }
}

export function computeEliteDamageTaken(
  kind: EliteKind | null,
  rawDamage: number,
  hpBefore: number,
  maxHp: number,
): number {
  if (
    kind === "armored" &&
    maxHp > 0 &&
    hpBefore > maxHp * ELITE.ARMORED_THRESHOLD_RATIO
  ) {
    return Math.round(rawDamage * ELITE.ARMORED_DAMAGE_MULT * 100) / 100;
  }
  return rawDamage;
}

export function computeBurstAngles(baseAngle: number): number[] {
  const spreadRad = (ELITE.BURST_SPREAD_DEG * Math.PI) / 180;
  const count = ELITE.BURST_PROJECTILES;
  if (count <= 1) {
    return [baseAngle];
  }
  return Array.from(
    { length: count },
    (_, i) => baseAngle + (-1 + (2 * i) / (count - 1)) * spreadRad,
  );
}
