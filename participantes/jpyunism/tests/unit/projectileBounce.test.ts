import { describe, expect, it } from "vitest";
import {
  computeVelocityToward,
  findSmartRicochetTarget,
  reflectOffAabb,
  registerProjectileHit,
} from "../../src/systems/ProjectileBounce";
import type { Aabb } from "../../src/systems/LineOfSight";

describe("registerProjectileHit", () => {
  it("prevents hitting the same target twice in one pass", () => {
    const target = { id: "enemy-1" };
    const hitSet = new Set<typeof target>();
    expect(registerProjectileHit(hitSet, target)).toBe(true);
    expect(registerProjectileHit(hitSet, target)).toBe(false);
  });
});

describe("findSmartRicochetTarget", () => {
  it("selects the nearest living unhit target within radius", () => {
    const hit = { x: 100, y: 100, isAlive: true };
    const dead = { x: 120, y: 100, isAlive: false };
    const far = { x: 400, y: 100, isAlive: true };
    const near = { x: 180, y: 120, isAlive: true };
    const mid = { x: 240, y: 100, isAlive: true };
    const excluded = new Set([hit]);

    const next = findSmartRicochetTarget(
      100,
      100,
      [hit, dead, far, mid, near],
      excluded,
      220,
    );
    expect(next).toBe(near);
  });

  it("prefers targets with clear line of sight past pillars", () => {
    const blocked = { x: 250, y: 100, isAlive: true };
    const clear = { x: 100, y: 240, isAlive: true };
    const pillar: Aabb = { x: 170, y: 84, w: 32, h: 32 };

    const next = findSmartRicochetTarget(
      100,
      100,
      [blocked, clear],
      new Set(),
      220,
      [pillar],
    );
    expect(next).toBe(clear);
  });

  it("returns null when every candidate is blocked behind pillars", () => {
    const blocked = { x: 250, y: 100, isAlive: true };
    const pillar: Aabb = { x: 170, y: 84, w: 32, h: 32 };
    expect(
      findSmartRicochetTarget(100, 100, [blocked], new Set(), 220, [pillar]),
    ).toBeNull();
  });
});

describe("computeVelocityToward", () => {
  it("normalizes direction vector to requested speed", () => {
    const vel = computeVelocityToward(100, 100, 130, 140, 500);
    expect(vel.vx).toBeCloseTo(300, 4);
    expect(vel.vy).toBeCloseTo(400, 4);
  });
});

describe("reflectOffAabb", () => {
  const pillar: Aabb = { x: 200, y: 100, w: 32, h: 32 };

  it("inverts vx and separates horizontally on side impact", () => {
    const next = reflectOffAabb(198, 116, 5, 400, 50, pillar, 2);
    expect(next.vx).toBe(-400);
    expect(next.vy).toBe(50);
    expect(next.x).toBeLessThanOrEqual(pillar.x - 5 - 2);
  });

  it("inverts vy and separates vertically on top/bottom impact", () => {
    const next = reflectOffAabb(216, 98, 5, 50, 400, pillar, 2);
    expect(next.vx).toBe(50);
    expect(next.vy).toBe(-400);
    expect(next.y).toBeLessThanOrEqual(pillar.y - 5 - 2);
  });
});
