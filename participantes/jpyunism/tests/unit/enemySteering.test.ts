import { describe, expect, it } from "vitest";
import { STEERING } from "../../src/core/Constants";
import {
  computePillarSlideOffset,
  computeSeparationOffset,
} from "../../src/systems/EnemySteering";

describe("EnemySteering", () => {
  it("pushes overlapping enemies apart with equal, opposite, and bounded vectors", () => {
    const a = { x: 200, y: 200 };
    const b = { x: 200, y: 200 };
    const list = [a, b];

    const va = computeSeparationOffset(a, list);
    const vb = computeSeparationOffset(b, list);

    expect(Math.hypot(va.vx, va.vy)).toBeGreaterThan(0);
    expect(Math.hypot(va.vx, va.vy)).toBeLessThanOrEqual(STEERING.SEPARATION_MAX_SPEED + 0.01);
    expect(va.vx).toBeCloseTo(-vb.vx, 4);
    expect(va.vy).toBeCloseTo(-vb.vy, 4);
  });

  it("ignores neighbors outside SEPARATION_RADIUS_PX", () => {
    const a = { x: 100, y: 100 };
    const far = { x: 200, y: 100 };
    expect(computeSeparationOffset(a, [a, far])).toEqual({ vx: 0, vy: 0 });
  });

  it("computes a tangential slide around an obstructing Pillar without NaN", () => {
    const pillar = { x: 200, y: 184, w: 32, h: 32 };
    const slide = computePillarSlideOffset(186, 200, 100, 10, [pillar]);
    expect(Number.isFinite(slide.vx)).toBe(true);
    expect(Number.isFinite(slide.vy)).toBe(true);
    expect(Math.abs(slide.vy)).toBeGreaterThan(0);
  });
});
