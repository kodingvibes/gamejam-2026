import { LEVEL_UP } from "../core/Constants";

/** One active power-up effect. Timed effects have an expiry; permanent ones do not. */
export type PowerUpActivity = {
  id: string;
  permanent: boolean;
  expiresAt: number | null;
  stacks: number;
};

export type PowerUpBaseStats = {
  speed: number;
  maxShield: number;
  weapons: ReadonlyArray<{ damage: number; cooldown: number }>;
};

export type PowerUpComputedStats = {
  speed: number;
  maxShield: number;
  weapons: Array<{ damage: number; cooldown: number }>;
};

/**
 * Adds or refreshes one timed effect. A refresh only moves its expiry; it
 * never adds another stack, so removing it cannot leave residual modifiers.
 */
export function refreshTimedPowerUp(
  active: PowerUpActivity[],
  id: string,
  durationMs: number,
  nowMs: number,
): PowerUpActivity[] {
  const existing = active.find((entry) => entry.id === id && !entry.permanent);
  if (existing) {
    return active.map((entry) =>
      entry === existing
        ? { ...entry, expiresAt: nowMs + durationMs }
        : entry,
    );
  }
  return [
    ...active,
    { id, permanent: false, expiresAt: nowMs + durationMs, stacks: 1 },
  ];
}

/** Drops effects whose expiry has been reached while preserving permanent ones. */
export function pruneExpiredPowerUps(
  active: PowerUpActivity[],
  nowMs: number,
): PowerUpActivity[] {
  return active.filter(
    (entry) => entry.expiresAt === null || nowMs < entry.expiresAt,
  );
}

/** Timed effects stay offerable; already-owned permanent effects do not. */
export function getEligiblePowerUps<T extends { id: string; duration: number }>(
  catalog: T[],
  active: PowerUpActivity[],
): T[] {
  const ownedPermanentIds = new Set(
    active.filter((entry) => entry.permanent).map((entry) => entry.id),
  );
  return catalog.filter((entry) => !ownedPermanentIds.has(entry.id));
}

/** Samples up to `count` eligible entries without replacement. */
export function selectPowerUpOffers<T extends { id: string; duration: number }>(
  catalog: T[],
  active: PowerUpActivity[],
  count: number,
): T[] {
  const pool = getEligiblePowerUps(catalog, active).slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
}

/**
 * Rebuilds stats from immutable post-meta bases plus the active effect IDs.
 * Reapplying a buff therefore cannot compound its multiplier.
 */
export function computePowerUpStats(
  base: PowerUpBaseStats,
  active: ReadonlyArray<{ id: string }>,
): PowerUpComputedStats {
  const ids = new Set(active.map((entry) => entry.id));
  let speed = base.speed;
  let maxShield = base.maxShield;
  let damageMultiplier = 1;
  let cooldownMultiplier = 1;

  if (ids.has("speed-boost")) {
    speed *= 1 + LEVEL_UP.SPEED_BOOST_PCT;
  }
  if (ids.has("damage-boost")) {
    damageMultiplier = 1 + LEVEL_UP.DAMAGE_BOOST_PCT;
  }
  if (ids.has("cadence-boost")) {
    cooldownMultiplier = 1 - LEVEL_UP.CADENCE_BOOST_PCT;
  }
  if (ids.has("shield-boost")) {
    maxShield += LEVEL_UP.SHIELD_SURGE_AMOUNT;
  }

  return {
    speed: Math.round(speed),
    maxShield: Math.round(maxShield),
    weapons: base.weapons.map((weapon) => ({
      damage: Math.round(weapon.damage * damageMultiplier),
      cooldown: Math.max(50, Math.round(weapon.cooldown * cooldownMultiplier)),
    })),
  };
}
