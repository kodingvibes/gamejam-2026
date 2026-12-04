import { describe, expect, it } from "vitest";
import {
  computePowerUpStats,
  getEligiblePowerUps,
  pruneExpiredPowerUps,
  refreshTimedPowerUp,
  selectPowerUpOffers,
  type PowerUpActivity,
} from "../../src/systems/PowerUpStacking";

const timed = (id: string, duration: number = 30_000) => ({ id, duration });
const permanent = (id: string) => ({ id, duration: -1 });

describe("refreshTimedPowerUp", () => {
  it("creates one entry that expires at now + duration", () => {
    const active = refreshTimedPowerUp([], "speed-boost", 30_000, 1_000);
    expect(active).toEqual([
      { id: "speed-boost", permanent: false, expiresAt: 31_000, stacks: 1 },
    ]);
  });

  it("refreshes an active timed power-up without multiplying its stacks", () => {
    const active = refreshTimedPowerUp(
      [{ id: "speed-boost", permanent: false, expiresAt: 31_000, stacks: 1 }],
      "speed-boost",
      30_000,
      5_000,
    );
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({ id: "speed-boost", expiresAt: 35_000, stacks: 1 });
  });

  it("keeps different timed power-ups independent", () => {
    const active = refreshTimedPowerUp(
      refreshTimedPowerUp([], "speed-boost", 30_000, 1_000),
      "damage-boost",
      30_000,
      2_000,
    );
    expect(active.map((entry) => entry.id).sort()).toEqual(["damage-boost", "speed-boost"]);
    expect(active.map((entry) => entry.expiresAt).sort((a, b) => a - b)).toEqual([31_000, 32_000]);
  });
});

describe("pruneExpiredPowerUps", () => {
  it("keeps permanent and active timed effects", () => {
    const active: PowerUpActivity[] = [
      { id: "permanent", permanent: true, expiresAt: null, stacks: 1 },
      { id: "active", permanent: false, expiresAt: 31_000, stacks: 1 },
      { id: "expired", permanent: false, expiresAt: 29_000, stacks: 1 },
    ];
    expect(pruneExpiredPowerUps(active, 30_000).map((entry) => entry.id)).toEqual([
      "permanent",
      "active",
    ]);
  });

  it("removes a refreshed effect exactly at its new expiry", () => {
    const active = refreshTimedPowerUp([], "speed-boost", 30_000, 1_000);
    expect(pruneExpiredPowerUps(active, 30_999)).toHaveLength(1);
    expect(pruneExpiredPowerUps(active, 31_000)).toHaveLength(0);
  });
});

describe("power-up offers", () => {
  it("excludes owned permanent power-ups from later offers", () => {
    const active: PowerUpActivity[] = [
      { id: "bouncing-shots", permanent: true, expiresAt: null, stacks: 1 },
    ];
    const eligible = getEligiblePowerUps(
      [timed("speed-boost"), permanent("bouncing-shots")],
      active,
    );
    expect(eligible.map((entry) => entry.id)).toEqual(["speed-boost"]);
  });

  it("samples three unique eligible entries without replacement", () => {
    const offers = selectPowerUpOffers(
      [timed("a"), timed("b"), timed("c"), timed("d")],
      [],
      3,
    );
    expect(offers).toHaveLength(3);
    expect(new Set(offers.map((entry) => entry.id)).size).toBe(3);
  });
});

describe("computePowerUpStats", () => {
  const base = {
    speed: 200,
    maxShield: 50,
    weapons: [{ damage: 100, cooldown: 1_000 }],
  };

  it("restores exact post-meta bases after a refreshed timed buff expires", () => {
    const overclock = [timed("speed-boost")];
    expect(computePowerUpStats(base, overclock).speed).toBe(230);
    expect(computePowerUpStats(base, overclock).speed).toBe(230);
    expect(computePowerUpStats(base, []).speed).toBe(200);
  });

  it("applies cadence once and restores base cooldown on expiry", () => {
    const cadence = [timed("cadence-boost")];
    expect(computePowerUpStats(base, cadence).weapons[0]?.cooldown).toBe(700);
    expect(computePowerUpStats(base, cadence).weapons[0]?.cooldown).toBe(700);
    expect(computePowerUpStats(base, []).weapons[0]?.cooldown).toBe(1_000);
  });
});
