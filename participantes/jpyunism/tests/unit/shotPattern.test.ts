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
});
