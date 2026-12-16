import { describe, expect, it } from "vitest";
import { PICKUP } from "../../src/core/Constants";
import {
  ArenaLootStore,
  computeCollectedCredits,
  computeRepairDropChance,
} from "../../src/systems/ArenaLoot";

describe("ArenaLootStore", () => {
  it("merges nearby credits within MERGE_RADIUS_PX without growing active count", () => {
    const store = new ArenaLootStore();
    const a = store.spawnCredit(100, 100, 2, 1000);
    const b = store.spawnCredit(120, 105, 3, 1200);
    expect(store.count).toBe(1);
    expect(b.id).toBe(a.id);
    expect(b.value).toBe(5);

    store.spawnCredit(250, 100, 2, 1300);
    expect(store.count).toBe(2);
  });

  it("enforces MAX_ACTIVE = 60 cap cleanly and prioritizes preserving overdrives", () => {
    const store = new ArenaLootStore();
    store.spawnOverdrive(50, 50, "overdrive-triple", 100);
    for (let i = 0; i < 80; i++) {
      store.spawnCredit(100 + i * 50, 200, 2, 200 + i * 10);
    }
    expect(store.count).toBeLessThanOrEqual(PICKUP.MAX_ACTIVE);
    expect(store.pickups.some((p) => p.kind === "overdrive")).toBe(true);
  });

  it("raises Repair Cell drop chance below 50% HP and applies combo + magnet scaling", () => {
    expect(computeRepairDropChance(80, 100)).toBeCloseTo(PICKUP.REPAIR_CHANCE_BASE, 4);
    expect(computeRepairDropChance(49, 100)).toBeCloseTo(PICKUP.REPAIR_CHANCE_LOW_HP, 4);
    expect(computeCollectedCredits(4, 2.0, 1.15)).toBe(9);
  });

  it("pulls all arena credits and repair cells on Pulse Magnet activation", () => {
    const store = new ArenaLootStore();
    store.spawnCredit(900, 900, 5, 1000);
    store.spawnRepair(50, 800, 1000);
    store.spawnOverdrive(950, 950, "overdrive-frenzy", 1000);

    store.triggerPulseMagnet();
    const credit = store.pickups.find((p) => p.kind === "credit")!;
    const repair = store.pickups.find((p) => p.kind === "repair")!;
    const overdrive = store.pickups.find((p) => p.kind === "overdrive")!;
    expect(credit.magnetized).toBe(true);
    expect(repair.magnetized).toBe(true);
    expect(overdrive.magnetized).toBe(false);

    let collectedTotal = 0;
    for (let t = 1050; t <= 4000; t += 50) {
      const res = store.step(t, 50, 100, 100, PICKUP.BASE_MAGNET_RADIUS_PX);
      collectedTotal += res.collected.length;
    }
    expect(collectedTotal).toBe(2);
    expect(store.count).toBe(1);
  });
});
