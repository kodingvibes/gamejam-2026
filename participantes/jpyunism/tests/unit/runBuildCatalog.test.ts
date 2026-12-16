import { describe, expect, it } from "vitest";
import { LEVEL_UP, PICKUP } from "../../src/core/Constants";
import {
  RUN_BUILD_CARDS,
  computeRunBuildStats,
  getEligibleBuildCards,
  resolveBuildCardId,
  sampleBuildOffers,
} from "../../src/systems/RunBuildCatalog";

describe("RunBuildCatalog", () => {
  it("contains 12 universal cards and 10 weapon evolutions (2 per weapon)", () => {
    const universal = RUN_BUILD_CARDS.filter((c) => c.category === "universal");
    const evolutions = RUN_BUILD_CARDS.filter((c) => c.category === "evolution");
    expect(universal).toHaveLength(12);
    expect(evolutions).toHaveLength(10);

    for (const weaponId of [
      "PlasmaGun",
      "PulseRifle",
      "GrenadeLauncher",
      "ElectricBeam",
      "Flamethrower",
    ] as const) {
      expect(evolutions.filter((e) => e.weaponId === weaponId)).toHaveLength(2);
    }
  });

  it("gates Weapon Evolutions behind minLevel 3 and equipped weapons", () => {
    const emptyStacks = new Map<string, number>();

    const lv2 = getEligibleBuildCards(2, ["PlasmaGun", "Flamethrower"], emptyStacks);
    expect(lv2.every((c) => c.category === "universal")).toBe(true);

    const lv3 = getEligibleBuildCards(
      LEVEL_UP.EVOLUTION_MIN_LEVEL,
      ["PlasmaGun", "Flamethrower"],
      emptyStacks,
    );
    const evos = lv3.filter((c) => c.category === "evolution");
    expect(evos.map((e) => e.id).sort()).toEqual([
      "evo-flame-jet",
      "evo-flame-napalm",
      "evo-plasma-nova",
      "evo-plasma-photonic",
    ]);
  });

  it("excludes cards that have reached maxStacks and samples unique offers", () => {
    const stacks = new Map<string, number>([
      ["kinetic-amp", 3],
      ["split-prism", 1],
      ["vector-bounce", 1],
    ]);

    const eligible = getEligibleBuildCards(4, ["PlasmaGun", "PulseRifle"], stacks);
    const ids = eligible.map((c) => c.id);
    expect(ids).not.toContain("kinetic-amp");
    expect(ids).not.toContain("split-prism");
    expect(ids).toContain("vector-bounce");

    const offers = sampleBuildOffers(4, ["PlasmaGun", "PulseRifle"], stacks, 3);
    expect(offers).toHaveLength(3);
    expect(new Set(offers.map((o) => o.id)).size).toBe(3);
  });

  it("resolves legacy upgrade IDs and computes cumulative stats + temporary overdrive cleanly", () => {
    expect(resolveBuildCardId("bouncing-shots")).toBe("vector-bounce");
    expect(resolveBuildCardId("damage-boost")).toBe("kinetic-amp");
    expect(resolveBuildCardId("shield-boost")).toBe("aegis-capacitor");

    const base = {
      speed: 200,
      maxShield: 50,
      shieldRechargeRate: 12,
      weapons: [{ damage: 100, cooldown: 1000 }],
    };
    const stacks = new Map<string, number>([
      ["kinetic-amp", 2],
      ["cadence-servos", 2],
      ["neon-thrusters", 1],
      ["aegis-capacitor", 2],
      ["magnet-field", 2],
      ["swap-turbine", 2],
      ["vector-bounce", 2],
      ["piercing-core", 1],
    ]);

    const withFrenzy = computeRunBuildStats(base, stacks, ["overdrive-frenzy"]);
    expect(withFrenzy.speed).toBe(Math.round(200 * 1.12 * 1.2));
    expect(withFrenzy.maxShield).toBe(50 + 60);
    expect(withFrenzy.shieldRechargeRate).toBeCloseTo(12 * 1.4, 2);
    expect(withFrenzy.magnetRadiusPx).toBe(PICKUP.BASE_MAGNET_RADIUS_PX + 110);
    expect(withFrenzy.creditValueMultiplier).toBeCloseTo(1.3, 4);
    expect(withFrenzy.bonusBounces).toBe(2);
    expect(withFrenzy.bonusPierces).toBe(1);
    expect(withFrenzy.hotSwapShieldRestore).toBe(LEVEL_UP.SWAP_TURBINE_SHIELD_R2);
    expect(withFrenzy.weapons[0]?.damage).toBe(136);
    expect(withFrenzy.weapons[0]?.cooldown).toBe(Math.round(1000 * 0.72 * 0.55));

    const withoutFrenzy = computeRunBuildStats(base, stacks, []);
    expect(withoutFrenzy.speed).toBe(Math.round(200 * 1.12));
    expect(withoutFrenzy.weapons[0]?.cooldown).toBe(720);
  });
});
