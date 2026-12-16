import { describe, expect, it } from "vitest";
import { ELITE, WAVE } from "../../src/core/Constants";
import {
  getEliteCountForWave,
  getEnemyHealthMultiplier,
  getEnemySpeedMultiplier,
  getHordeProfileForWave,
  getSpawnIntervalForWave,
} from "../../src/systems/WaveSchedule";

describe("wave schedule (continuous post-Wave 7 scaling)", () => {
  it("uses Wave 1 as the base difficulty", () => {
    expect(getSpawnIntervalForWave(1)).toBe(WAVE.SPAWN_INTERVAL_MAX_MS);
    expect(getEnemyHealthMultiplier(1)).toBe(1);
    expect(getEnemySpeedMultiplier(1)).toBe(1);
  });

  it("tightens spawn cadence through Wave 7 and keeps tightening asymptotically to floor", () => {
    const intervals = [1, 2, 3, 4, 5, 6, 7].map(getSpawnIntervalForWave);
    for (let i = 1; i < intervals.length; i++) {
      expect(intervals[i]).toBeLessThan(intervals[i - 1] ?? Infinity);
    }
    expect(getSpawnIntervalForWave(7)).toBe(WAVE.SPAWN_INTERVAL_WAVE7_MS);
    expect(getSpawnIntervalForWave(15)).toBeLessThan(getSpawnIntervalForWave(7));
    expect(getSpawnIntervalForWave(15)).toBeGreaterThanOrEqual(WAVE.SPAWN_INTERVAL_FLOOR_MS);
    expect(getSpawnIntervalForWave(120)).toBeGreaterThanOrEqual(WAVE.SPAWN_INTERVAL_FLOOR_MS);
  });

  it("continues scaling enemy health past Wave 7 and speed up to cap", () => {
    expect(getEnemyHealthMultiplier(7)).toBeCloseTo(1.72, 4);
    expect(getEnemyHealthMultiplier(15)).toBeGreaterThan(getEnemyHealthMultiplier(7));
    expect(getEnemySpeedMultiplier(3)).toBe(1);
    expect(getEnemySpeedMultiplier(4)).toBeGreaterThan(1);
    expect(getEnemySpeedMultiplier(40)).toBe(WAVE.SPEED_MULT_CAP);
  });

  it("rotates themed Hordes and schedules Elites from Wave 3+", () => {
    expect(getHordeProfileForWave(2).id).toBe("enjambre-coral");
    expect(getHordeProfileForWave(3).id).toBe("fuego-cruzado");
    expect(getHordeProfileForWave(4).id).toBe("escolta-acorazada");
    expect(getHordeProfileForWave(5).id).toBe("enjambre-coral");

    expect(getEliteCountForWave(1)).toBe(0);
    expect(getEliteCountForWave(2)).toBe(0);
    expect(getEliteCountForWave(ELITE.MIN_WAVE)).toBe(1);
    expect(getEliteCountForWave(ELITE.DOUBLE_WAVE)).toBe(2);
  });

  it("clamps Wave 0 and negative waves to base values", () => {
    expect(getSpawnIntervalForWave(0)).toBe(WAVE.SPAWN_INTERVAL_MAX_MS);
    expect(getEnemyHealthMultiplier(0)).toBe(1);
    expect(getSpawnIntervalForWave(-4)).toBe(WAVE.SPAWN_INTERVAL_MAX_MS);
    expect(getEnemyHealthMultiplier(-4)).toBe(1);
  });
});
