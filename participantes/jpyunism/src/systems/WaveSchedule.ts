import { ELITE, WAVE } from "../core/Constants";

export type HordeThemeId =
  | "enjambre-coral"
  | "fuego-cruzado"
  | "escolta-acorazada";

export interface HordeProfile {
  id: HordeThemeId;
  displayName: string;
  totalUnits: number;
  tankCount: number;
  shooterRatio: number;
  flankingEdges: boolean;
}

/** Normalizes a wave number so Wave 1 is always the base difficulty. */
function normalizeWave(wave: number): number {
  return Number.isFinite(wave) ? Math.max(1, Math.floor(wave)) : 1;
}

/**
 * Continuous trickle spawn interval: drops linearly from 2800 ms (Wave 1) to
 * 1150 ms (Wave 7), then decays asymptotically toward the 720 ms safety floor.
 */
export function getSpawnIntervalForWave(wave: number): number {
  const w = normalizeWave(wave);
  if (w <= 7) {
    const progress = w - 1;
    const span = WAVE.SPAWN_INTERVAL_MAX_MS - WAVE.SPAWN_INTERVAL_WAVE7_MS;
    return Math.round(WAVE.SPAWN_INTERVAL_MAX_MS - (span * progress) / 6);
  }
  const excess = w - 7;
  const headroom = WAVE.SPAWN_INTERVAL_WAVE7_MS - WAVE.SPAWN_INTERVAL_FLOOR_MS;
  const drop = headroom * (1 - Math.exp(-WAVE.POST_WAVE7_DECAY_RATE * excess));
  return Math.max(
    WAVE.SPAWN_INTERVAL_FLOOR_MS,
    Math.round(WAVE.SPAWN_INTERVAL_WAVE7_MS - drop),
  );
}

/**
 * Uncapped enemy HP multiplier: +12% per wave through Wave 7 (1.72x), then
 * continues scaling smoothly (+10% additive per wave past 7) without a ceiling.
 */
export function getEnemyHealthMultiplier(wave: number): number {
  const w = normalizeWave(wave);
  if (w <= 7) {
    return Math.round((1 + (w - 1) * WAVE.HP_GROWTH_TO_WAVE7) * 100) / 100;
  }
  const baseWave7 = 1 + 6 * WAVE.HP_GROWTH_TO_WAVE7;
  return (
    Math.round((baseWave7 + (w - 7) * WAVE.HP_GROWTH_POST_WAVE7) * 100) / 100
  );
}

/** Enemy speed multiplier: ramps from Wave 4 onward up to 1.20x cap. */
export function getEnemySpeedMultiplier(wave: number): number {
  const w = normalizeWave(wave);
  if (w < WAVE.SPEED_GROWTH_START_WAVE) {
    return 1;
  }
  const steps = w - WAVE.SPEED_GROWTH_START_WAVE + 1;
  return Math.min(
    WAVE.SPEED_MULT_CAP,
    Math.round((1 + steps * WAVE.SPEED_GROWTH_PER_WAVE) * 100) / 100,
  );
}

const HORDE_ROTATION: readonly HordeThemeId[] = [
  "enjambre-coral",
  "fuego-cruzado",
  "escolta-acorazada",
];

/** Rotates thematic Hordes cleanly with scaling unit count per wave. */
export function getHordeProfileForWave(wave: number): HordeProfile {
  const w = normalizeWave(wave);
  const index = Math.max(0, w - 2) % HORDE_ROTATION.length;
  const id = HORDE_ROTATION[index]!;
  const extraUnits = Math.floor((w - 1) / 2);

  switch (id) {
    case "enjambre-coral":
      return {
        id,
        displayName: "ENJAMBRE CORAL",
        totalUnits: WAVE.HORDE_BASE_UNITS + 2 + extraUnits,
        tankCount: 1,
        shooterRatio: 0.2,
        flankingEdges: false,
      };
    case "fuego-cruzado":
      return {
        id,
        displayName: "FUEGO CRUZADO",
        totalUnits: WAVE.HORDE_BASE_UNITS + extraUnits,
        tankCount: 1,
        shooterRatio: 0.55,
        flankingEdges: true,
      };
    case "escolta-acorazada":
      return {
        id,
        displayName: "ESCOLTA ACORAZADA",
        totalUnits: WAVE.HORDE_BASE_UNITS + extraUnits,
        tankCount: 2 + Math.floor(w / 5),
        shooterRatio: 0.4,
        flankingEdges: false,
      };
  }
}

/** Returns guaranteed Elite count for a Horde triggered at `wave`. */
export function getEliteCountForWave(wave: number): number {
  const w = normalizeWave(wave);
  if (w < ELITE.MIN_WAVE) {
    return 0;
  }
  return w >= ELITE.DOUBLE_WAVE ? 2 : 1;
}
