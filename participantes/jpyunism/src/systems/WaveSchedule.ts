import { WAVE } from "../core/Constants";

/** Normalizes a wave number so Wave 1 is always the base difficulty. */
function normalizeWave(wave: number): number {
  return Number.isFinite(wave) ? Math.max(1, Math.floor(wave)) : 1;
}

/** Deterministic trickle cadence for a wave, clamped to the design floor. */
export function getSpawnIntervalForWave(wave: number): number {
  const normalized = normalizeWave(wave);
  const progress = Math.min(normalized - 1, WAVE.DIFFICULTY_WAVE_CAP);
  const range = WAVE.SPAWN_INTERVAL_MAX_MS - WAVE.SPAWN_INTERVAL_MIN_MS;
  return Math.round(
    WAVE.SPAWN_INTERVAL_MAX_MS - (range * progress) / WAVE.DIFFICULTY_WAVE_CAP,
  );
}

/** Enemy HP multiplier for a wave, capped at the configured difficulty cap. */
export function getEnemyHealthMultiplier(wave: number): number {
  const normalized = normalizeWave(wave);
  const cappedProgress = Math.min(
    normalized - 1,
    WAVE.DIFFICULTY_WAVE_CAP,
  );
  return 1 + cappedProgress * WAVE.DIFFICULTY_MULTIPLIER_PER_WAVE;
}
