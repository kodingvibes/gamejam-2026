import { describe, expect, it } from "vitest";
import {
  getEnemyHealthMultiplier,
  getSpawnIntervalForWave,
} from "../../src/systems/WaveSchedule";

describe("wave schedule", () => {
  it("uses Wave 1 as the base difficulty", () => {
    expect(getSpawnIntervalForWave(1)).toBe(3000);
    expect(getEnemyHealthMultiplier(1)).toBe(1);
  });

  it("tightens spawn cadence every wave until the floor", () => {
    const intervals = [1, 2, 3, 4, 5, 6, 7].map(getSpawnIntervalForWave);
    for (let i = 1; i < intervals.length - 1; i++) {
      expect(intervals[i]).toBeLessThan(intervals[i - 1] ?? Infinity);
    }
    expect(getSpawnIntervalForWave(7)).toBe(1200);
    expect(getSpawnIntervalForWave(100)).toBe(1200);
  });

  it("caps enemy health scaling at Wave 7", () => {
    expect(getEnemyHealthMultiplier(7)).toBe(1.6);
    expect(getEnemyHealthMultiplier(100)).toBe(1.6);
  });

  it("clamps Wave 0 and negative waves to base values", () => {
    expect(getSpawnIntervalForWave(0)).toBe(3000);
    expect(getEnemyHealthMultiplier(0)).toBe(1);
    expect(getSpawnIntervalForWave(-4)).toBe(3000);
    expect(getEnemyHealthMultiplier(-4)).toBe(1);
  });
});
