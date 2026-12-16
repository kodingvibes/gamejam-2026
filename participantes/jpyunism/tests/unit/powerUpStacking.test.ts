import { describe, expect, it } from "vitest";
import { OVERDRIVE } from "../../src/core/Constants";
import {
  addPermanentStack,
  computePowerUpStats,
  getEligiblePowerUps,
  pruneExpiredPowerUps,
  refreshTimedPowerUp,
  selectPowerUpOffers,
  type PowerUpActivity,
} from "../../src/systems/PowerUpStacking";

const permanent = (id: string) => ({ id, duration: -1 });

describe("addPermanentStack", () => {
  it("accumulates permanent build stacks up to maxStacks", () => {
    let active = addPermanentStack([], "kinetic-amp", 3);
    active = addPermanentStack(active, "kinetic-amp", 3);
    active = addPermanentStack(active, "kinetic-amp", 3);
    active = addPermanentStack(active, "kinetic-amp", 3);

    expect(active).toEqual([
      { id: "kinetic-amp", permanent: true, expiresAt: null, stacks: 3 },
    ]);
  });
});

describe("refreshTimedPowerUp — Cápsulas Overdrive", () => {
  it("creates and refreshes a 15 s Overdrive without stacking multiples", () => {
    const active = refreshTimedPowerUp([], "overdrive-frenzy", OVERDRIVE.DURATION_MS, 1_000);
    expect(active).toEqual([
      {
        id: "overdrive-frenzy",
        permanent: false,
        expiresAt: 1_000 + OVERDRIVE.DURATION_MS,
        stacks: 1,
      },
    ]);

    const refreshed = refreshTimedPowerUp(
      active,
      "overdrive-frenzy",
      OVERDRIVE.DURATION_MS,
      6_000,
    );
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0]?.expiresAt).toBe(6_000 + OVERDRIVE.DURATION_MS);
  });

  it("drops expired Overdrive entries while keeping permanent build stacks", () => {
    const active: PowerUpActivity[] = [
      { id: "kinetic-amp", permanent: true, expiresAt: null, stacks: 2 },
      { id: "overdrive-frenzy", permanent: false, expiresAt: 16_000, stacks: 1 },
    ];
    expect(pruneExpiredPowerUps(active, 15_999).map((e) => e.id)).toEqual([
      "kinetic-amp",
      "overdrive-frenzy",
    ]);
    expect(pruneExpiredPowerUps(active, 16_000).map((e) => e.id)).toEqual([
      "kinetic-amp",
    ]);
  });
});

describe("eligible offers and stat computation", () => {
  it("excludes owned permanent entries and samples unique offers", () => {
    const active: PowerUpActivity[] = [
      { id: "split-prism", permanent: true, expiresAt: null, stacks: 1 },
    ];
    const eligible = getEligiblePowerUps(
      [permanent("kinetic-amp"), permanent("split-prism"), permanent("phase-wake")],
      active,
    );
    expect(eligible.map((e) => e.id)).toEqual(["kinetic-amp", "phase-wake"]);

    const sampled = selectPowerUpOffers(
      [permanent("a"), permanent("b"), permanent("c"), permanent("d")],
      [],
      3,
    );
    expect(sampled).toHaveLength(3);
    expect(new Set(sampled.map((e) => e.id)).size).toBe(3);
  });

  it("computes permanent speed/cadence/damage stacks + temporary Overdrive without drift", () => {
    const base = {
      speed: 200,
      maxShield: 50,
      weapons: [{ damage: 100, cooldown: 1_000 }],
    };
    const permanentOnly = computePowerUpStats(base, [
      { id: "kinetic-amp", stacks: 2 },
      { id: "cadence-servos", stacks: 1 },
    ]);
    expect(permanentOnly.weapons[0]).toEqual({ damage: 136, cooldown: 860 });

    const withFrenzy = computePowerUpStats(base, [
      { id: "kinetic-amp", stacks: 2 },
      { id: "cadence-servos", stacks: 1 },
      { id: "overdrive-frenzy", stacks: 1 },
    ]);
    expect(withFrenzy.speed).toBe(240);
    expect(withFrenzy.weapons[0]?.cooldown).toBe(Math.round(860 * 0.55));
  });
});
