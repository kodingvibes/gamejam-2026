import { describe, expect, it } from "vitest";
import { resolveAim, resolveMovement } from "../../src/core/InputVector";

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

describe("resolveAim", () => {
  const previous = { x: 0, y: -1 };

  it("preserves the previous direction when a mobile stick is released", () => {
    expect(resolveAim({ x: 1, y: 0 }, { x: 0, y: 0 }, previous, true)).toEqual(previous);
  });

  it("defaults to aiming right with no prior input", () => {
    expect(resolveAim({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, false)).toEqual({ x: 1, y: 0 });
  });

  it("lets a desktop pointer override the previous direction", () => {
    expect(resolveAim({ x: 0, y: 2 }, { x: 0, y: 0 }, previous, false)).toEqual({ x: 0, y: 1 });
  });
});
