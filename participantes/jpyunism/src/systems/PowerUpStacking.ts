import {
  computeRunBuildStats,
  resolveBuildCardId,
} from "./RunBuildCatalog";

/** One active effect. Permanent build upgrades have no expiry; Overdrives expire in 15s. */
export type PowerUpActivity = {
  id: string;
  permanent: boolean;
  expiresAt: number | null;
  stacks: number;
};

export type PowerUpBaseStats = {
  speed: number;
  maxShield: number;
  shieldRechargeRate?: number;
  weapons: ReadonlyArray<{ damage: number; cooldown: number }>;
};

export type PowerUpComputedStats = {
  speed: number;
  maxShield: number;
  weapons: Array<{ damage: number; cooldown: number }>;
};

/**
 * Adds one stack of a permanent run upgrade up to `maxStacks`.
 */
export function addPermanentStack(
  active: PowerUpActivity[],
  id: string,
  maxStacks: number,
): PowerUpActivity[] {
  const existing = active.find((entry) => entry.id === id && entry.permanent);
  if (existing) {
    if (existing.stacks >= maxStacks) {
      return active;
    }
    return active.map((entry) =>
      entry === existing ? { ...entry, stacks: entry.stacks + 1 } : entry,
    );
  }
  return [
    ...active,
    { id, permanent: true, expiresAt: null, stacks: 1 },
  ];
}

/**
 * Adds or refreshes one timed effect (e.g. Cápsula Overdrive). A refresh moves
 * its expiry without multiplying stacks.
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

/** Excludes permanent entries that have reached maxStacks; timed effects stay offerable. */
export function getEligiblePowerUps<
  T extends { id: string; duration?: number; maxStacks?: number },
>(catalog: T[], active: PowerUpActivity[]): T[] {
  const stacksById = new Map<string, number>();
  for (const entry of active) {
    if (entry.permanent) {
      stacksById.set(entry.id, (stacksById.get(entry.id) ?? 0) + entry.stacks);
    }
  }
  return catalog.filter((entry) => {
    const cap = entry.maxStacks ?? ((entry.duration ?? -1) < 0 ? 1 : Infinity);
    return (stacksById.get(entry.id) ?? 0) < cap;
  });
}

/** Samples up to `count` eligible entries without replacement. */
export function selectPowerUpOffers<
  T extends { id: string; duration?: number; maxStacks?: number },
>(catalog: T[], active: PowerUpActivity[], count: number): T[] {
  const pool = getEligiblePowerUps(catalog, active).slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
}

/**
 * Rebuilds stats from immutable post-meta bases plus permanent build stacks
 * and active timed Overdrives. Never compounds multipliers on refresh.
 */
export function computePowerUpStats(
  base: PowerUpBaseStats,
  active: ReadonlyArray<{ id: string; stacks?: number }>,
): PowerUpComputedStats {
  const stacks = new Map<string, number>();
  const overdrives: string[] = [];

  for (const entry of active) {
    if (entry.id.startsWith("overdrive-")) {
      overdrives.push(entry.id);
      continue;
    }
    const canonical = resolveBuildCardId(entry.id);
    stacks.set(canonical, (stacks.get(canonical) ?? 0) + (entry.stacks ?? 1));
  }

  const computed = computeRunBuildStats(base, stacks, overdrives);
  return {
    speed: computed.speed,
    maxShield: computed.maxShield,
    weapons: computed.weapons,
  };
}
