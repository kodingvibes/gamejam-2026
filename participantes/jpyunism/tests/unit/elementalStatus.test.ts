import { describe, expect, it } from "vitest";
import { ELEMENTAL } from "../../src/core/Constants";
import {
  ElementalStatus,
  getWeaponElementalRole,
  selectArcChainTargets,
} from "../../src/systems/ElementalStatus";

describe("getWeaponElementalRole", () => {
  it("classifies primers and detonators for the 5 weapons", () => {
    expect(getWeaponElementalRole("Flamethrower")).toBe("burn");
    expect(getWeaponElementalRole("ElectricBeam")).toBe("shock");
    expect(getWeaponElementalRole("PlasmaGun")).toBe("detonator");
    expect(getWeaponElementalRole("PulseRifle")).toBe("detonator");
    expect(getWeaponElementalRole("GrenadeLauncher")).toBe("detonator");
  });
});

describe("ElementalStatus — Quemadura y Combustión", () => {
  it("emits periodic Burn DoT ticks and stops cleanly after expiring", () => {
    const status = new ElementalStatus();
    status.applyBurn(1000);

    expect(status.isBurning(1000)).toBe(true);
    expect(status.isBurning(3999)).toBe(true);
    expect(status.isBurning(4000)).toBe(false);

    expect(status.consumeBurnDamage(1499)).toBe(0);
    expect(status.consumeBurnDamage(1500)).toBe(ELEMENTAL.BURN_TICK_DAMAGE);
    expect(status.consumeBurnDamage(2500)).toBe(ELEMENTAL.BURN_TICK_DAMAGE * 2);
    expect(status.consumeBurnDamage(4500)).toBe(ELEMENTAL.BURN_TICK_DAMAGE * 3);
    expect(status.consumeBurnDamage(5500)).toBe(0);
  });

  it("supports scaled tick damage and refreshing without delaying the next tick", () => {
    const status = new ElementalStatus();
    status.applyBurn(1000, 6);
    status.applyBurn(1400, 6);

    expect(status.consumeBurnDamage(1500)).toBe(6);
    expect(status.isBurning(4399)).toBe(true);
    expect(status.isBurning(4400)).toBe(false);
  });

  it("triggers Combustión only while burning and enforces internal cooldown", () => {
    const status = new ElementalStatus();
    expect(status.tryTriggerCombustion(1000)).toBe(false);

    status.applyBurn(1000);
    expect(status.tryTriggerCombustion(1200)).toBe(true);
    expect(status.tryTriggerCombustion(1200 + ELEMENTAL.COMBUSTION_COOLDOWN_MS - 1)).toBe(
      false,
    );
    expect(status.tryTriggerCombustion(1200 + ELEMENTAL.COMBUSTION_COOLDOWN_MS)).toBe(
      true,
    );
  });
});

describe("ElementalStatus — Electrificado y Arco en Cadena", () => {
  it("applies +20% vulnerability while electrified and reverts after expiry", () => {
    const status = new ElementalStatus();
    expect(status.getDamageTakenMultiplier(1000)).toBe(1);
    expect(status.scaleDamageForStatus(26, 1000)).toBe(26);

    status.applyShock(1000);
    expect(status.isElectrified(1500)).toBe(true);
    expect(status.getDamageTakenMultiplier(1500)).toBeCloseTo(1.2, 4);
    expect(status.scaleDamageForStatus(26, 1500)).toBeCloseTo(31.2, 4);

    expect(status.isElectrified(3500)).toBe(false);
    expect(status.getDamageTakenMultiplier(3500)).toBe(1);
  });

  it("triggers Arco en Cadena only while electrified and respects cooldown", () => {
    const status = new ElementalStatus();
    expect(status.tryTriggerArcChain(1000)).toBe(false);

    status.applyShock(1000);
    expect(status.tryTriggerArcChain(1100)).toBe(true);
    expect(status.tryTriggerArcChain(1100 + ELEMENTAL.ARC_CHAIN_COOLDOWN_MS - 1)).toBe(
      false,
    );
    expect(status.tryTriggerArcChain(1100 + ELEMENTAL.ARC_CHAIN_COOLDOWN_MS)).toBe(
      true,
    );
  });

  it("selects up to 2 nearest living targets within 150 px excluding primary", () => {
    const primary = { id: "primary", isAlive: true, x: 100, y: 100 };
    const nearA = { id: "nearA", isAlive: true, x: 160, y: 100 };
    const nearB = { id: "nearB", isAlive: true, x: 100, y: 210 };
    const deadNear = { id: "dead", isAlive: false, x: 110, y: 100 };
    const furtherAlive = { id: "further", isAlive: true, x: 240, y: 100 };
    const outOfRange = { id: "far", isAlive: true, x: 300, y: 100 };

    const picked = selectArcChainTargets(primary.x, primary.y, primary, [
      primary,
      outOfRange,
      deadNear,
      furtherAlive,
      nearB,
      nearA,
    ]);

    expect(picked.map((t) => t.id)).toEqual(["nearA", "nearB"]);
  });
});
