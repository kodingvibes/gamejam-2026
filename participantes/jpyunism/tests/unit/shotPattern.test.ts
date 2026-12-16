import { describe, expect, it } from "vitest";
import { LEVEL_UP } from "../../src/core/Constants";
import { fireShotPattern } from "../../src/weapons/ShotPattern";

describe("fireShotPattern", () => {
  it("fires one shot at the aim angle when Triple Shot is inactive", () => {
    const angles: number[] = [];
    fireShotPattern((angle) => angles.push(angle), 1.25, false);
    expect(angles).toEqual([1.25]);
  });

  it("fires three distinct shots in a symmetric spread when active", () => {
    const angles: number[] = [];
    fireShotPattern((angle) => angles.push(angle), 1.25, true);
    expect(angles).toEqual([
      1.25 - LEVEL_UP.TRIPLE_SHOT_SPREAD_RAD,
      1.25,
      1.25 + LEVEL_UP.TRIPLE_SHOT_SPREAD_RAD,
    ]);
  });

  it("adds ±8° Split Prism side projectiles at 65% damage scale", () => {
    const shots: Array<{ angle: number; scale: number; extra: boolean }> = [];
    fireShotPattern(
      (angle, scale, extra) => shots.push({ angle, scale, extra }),
      0,
      false,
      true,
    );
    const prismRad = (LEVEL_UP.SPLIT_PRISM_SPREAD_DEG * Math.PI) / 180;
    expect(shots).toHaveLength(3);
    expect(shots[0]).toEqual({ angle: 0, scale: 1, extra: false });
    expect(shots[1]).toEqual({
      angle: -prismRad,
      scale: LEVEL_UP.SPLIT_PRISM_SIDE_DAMAGE_RATIO,
      extra: true,
    });
    expect(shots[2]).toEqual({
      angle: prismRad,
      scale: LEVEL_UP.SPLIT_PRISM_SIDE_DAMAGE_RATIO,
      extra: true,
    });
  });
});
