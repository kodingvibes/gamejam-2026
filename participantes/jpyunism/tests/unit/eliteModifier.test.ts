import { describe, expect, it } from "vitest";
import { ELITE } from "../../src/core/Constants";
import {
  computeBurstAngles,
  computeEliteDamageTaken,
  getEliteSpec,
} from "../../src/entities/EliteModifier";

describe("EliteModifier", () => {
  it("defines distinct modifiers for Veloz, Ráfaga and Blindado", () => {
    expect(getEliteSpec("swift").speedMultiplier).toBe(ELITE.SWIFT_SPEED_MULT);
    expect(getEliteSpec("swift").hpMultiplier).toBe(ELITE.HP_MULTIPLIER);
    expect(getEliteSpec("burst").label).toBe("RÁFAGA");
    expect(getEliteSpec("armored").label).toBe("BLINDADO");
  });

  it("reduces incoming damage on Armored elites only above 50% HP", () => {
    expect(computeEliteDamageTaken("armored", 40, 80, 100)).toBe(30);
    expect(computeEliteDamageTaken("armored", 40, 40, 100)).toBe(40);
    expect(computeEliteDamageTaken("swift", 40, 80, 100)).toBe(40);
  });

  it("computes a 3-shot radial fan for Burst elites", () => {
    const angles = computeBurstAngles(0);
    const spreadRad = (ELITE.BURST_SPREAD_DEG * Math.PI) / 180;
    expect(angles).toHaveLength(ELITE.BURST_PROJECTILES);
    expect(angles[0]).toBeCloseTo(-spreadRad, 5);
    expect(angles[1]).toBeCloseTo(0, 5);
    expect(angles[2]).toBeCloseTo(spreadRad, 5);
  });
});
