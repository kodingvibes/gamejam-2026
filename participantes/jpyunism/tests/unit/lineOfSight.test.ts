import { describe, expect, it } from "vitest";
import {
  computeBlockedStrafeVelocity,
  hasLineOfSight,
  isPointClearOfObstacles,
  segmentIntersectsAabb,
  type Aabb,
} from "../../src/systems/LineOfSight";

const pillar: Aabb = { x: 200, y: 100, w: 32, h: 32 };

describe("segmentIntersectsAabb", () => {
  it("detects horizontal, vertical and diagonal segments crossing an AABB", () => {
    expect(segmentIntersectsAabb(150, 116, 260, 116, pillar)).toBe(true);
    expect(segmentIntersectsAabb(216, 60, 216, 170, pillar)).toBe(true);
    expect(segmentIntersectsAabb(180, 80, 250, 150, pillar)).toBe(true);
  });

  it("returns false for segments clearly missing or ending before the AABB", () => {
    expect(segmentIntersectsAabb(150, 60, 260, 60, pillar)).toBe(false);
    expect(segmentIntersectsAabb(150, 116, 195, 116, pillar)).toBe(false);
    expect(segmentIntersectsAabb(240, 116, 300, 116, pillar)).toBe(false);
  });

  it("supports endpoints inside the AABB and inflation margin", () => {
    expect(segmentIntersectsAabb(210, 110, 280, 110, pillar)).toBe(true);
    expect(segmentIntersectsAabb(150, 99, 260, 99, pillar, 2)).toBe(true);
    expect(segmentIntersectsAabb(150, 95, 260, 95, pillar, 2)).toBe(false);
  });
});

describe("hasLineOfSight", () => {
  it("blocks sight when any pillar intersects the path and allows clear lanes", () => {
    expect(hasLineOfSight(120, 116, 320, 116, [pillar], 2)).toBe(false);
    expect(hasLineOfSight(120, 60, 320, 60, [pillar], 2)).toBe(true);
  });
});

describe("computeBlockedStrafeVelocity", () => {
  it("produces a perpendicular strafe velocity with magnitude equal to speed", () => {
    const vel = computeBlockedStrafeVelocity(400, 200, 200, 200, 60, 1, 200);
    expect(Math.hypot(vel.vx, vel.vy)).toBeCloseTo(60, 5);
    expect(Math.abs(vel.vy)).toBeGreaterThan(Math.abs(vel.vx));

    const opposite = computeBlockedStrafeVelocity(400, 200, 200, 200, 60, -1, 200);
    expect(Math.sign(opposite.vy)).toBe(-Math.sign(vel.vy));
  });

  it("adds slight radial recovery when far outside preferred distance", () => {
    const far = computeBlockedStrafeVelocity(600, 200, 200, 200, 60, 1, 200);
    expect(far.vx).toBeLessThan(0);
    expect(Math.hypot(far.vx, far.vy)).toBeCloseTo(60, 5);
  });
});

describe("isPointClearOfObstacles", () => {
  it("rejects points overlapping pillars or touching arena walls", () => {
    expect(isPointClearOfObstacles(216, 116, 22, 1280, 960, 8, [pillar])).toBe(false);
    expect(isPointClearOfObstacles(185, 116, 22, 1280, 960, 8, [pillar])).toBe(false);
    expect(isPointClearOfObstacles(15, 200, 22, 1280, 960, 8, [pillar])).toBe(false);
    expect(isPointClearOfObstacles(1270, 200, 22, 1280, 960, 8, [pillar])).toBe(false);
  });

  it("accepts open interior positions clear of walls and pillars", () => {
    expect(isPointClearOfObstacles(400, 400, 22, 1280, 960, 8, [pillar])).toBe(true);
  });
});
