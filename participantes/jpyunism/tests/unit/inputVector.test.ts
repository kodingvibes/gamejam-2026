import { describe, expect, it } from "vitest";
import {
  applyRadialDeadzone,
  resolveAim,
  resolveMovement,
  shouldAutoFire,
} from "../../src/core/InputVector";

describe("resolveMovement", () => {
  it("normalizes keyboard diagonals to unit magnitude", () => {
    const result = resolveMovement({ x: 1, y: 1 });
    expect(Math.hypot(result.x, result.y)).toBeCloseTo(1, 6);
    expect(result.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(result.y).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it("preserves analog magnitude below one", () => {
    expect(resolveMovement({ x: 0, y: 0 }, { x: 0.5, y: 0 })).toEqual({ x: 0.5, y: 0 });
  });

  it("clamps an oversized analog vector to unit length", () => {
    expect(resolveMovement({ x: 0, y: 0 }, { x: 2, y: 0 })).toEqual({ x: 1, y: 0 });
  });
});

describe("applyRadialDeadzone", () => {
  it("zeros vectors inside the deadzone while rescaling larger magnitudes cleanly", () => {
    expect(applyRadialDeadzone({ x: 0.1, y: 0.08 }, 0.15)).toEqual({ x: 0, y: 0 });
    expect(applyRadialDeadzone({ x: 0.15, y: 0 }, 0.15)).toEqual({ x: 0, y: 0 });

    const mid = applyRadialDeadzone({ x: 0.575, y: 0 }, 0.15);
    expect(mid.x).toBeCloseTo(0.5, 5);
    expect(mid.y).toBe(0);

    const full = applyRadialDeadzone({ x: 0.8, y: 0.8 }, 0.15);
    expect(Math.hypot(full.x, full.y)).toBeCloseTo(1, 5);
    expect(full.x).toBeCloseTo(full.y, 5);
  });
});

describe("resolveAim", () => {
  const previous = { x: 0, y: -1 };

  it("preserves the previous direction when a mobile stick is released", () => {
    expect(resolveAim({ x: 1, y: 0 }, { x: 0, y: 0 }, previous, true)).toEqual(previous);
  });

  it("ignores tiny mobile stick deflections inside the deadzone", () => {
    expect(resolveAim({ x: 1, y: 0 }, { x: 0.1, y: 0.05 }, previous, true)).toEqual(previous);
  });

  it("defaults to aiming right with no prior input", () => {
    expect(resolveAim({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, false)).toEqual({ x: 1, y: 0 });
  });

  it("lets a desktop pointer override the previous direction", () => {
    expect(resolveAim({ x: 0, y: 2 }, { x: 0, y: 0 }, previous, false)).toEqual({ x: 0, y: 1 });
  });
});

describe("shouldAutoFire", () => {
  it("requires right-stick radial magnitude at or above threshold", () => {
    expect(shouldAutoFire({ x: 0.34, y: 0 }, 0.35)).toBe(false);
    expect(shouldAutoFire({ x: 0.35, y: 0 }, 0.35)).toBe(true);
    expect(shouldAutoFire({ x: 0.28, y: 0.28 }, 0.35)).toBe(true);
    expect(shouldAutoFire({ x: 0, y: 0 }, 0.35)).toBe(false);
  });
});
