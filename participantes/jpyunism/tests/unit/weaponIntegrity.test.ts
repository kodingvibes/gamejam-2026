import { describe, expect, it } from "vitest";
import { computeWeaponDisplayDps } from "../../src/weapons/Weapon";
import {
  applyPitchJitter,
  isElectricWeaponKey,
  resolveWeaponPitch,
} from "../../src/audio/WeaponSfx";

describe("computeWeaponDisplayDps", () => {
  it("computes real multi-pellet and zone DPS matching Constants", () => {
    expect(computeWeaponDisplayDps("PlasmaGun")).toBe(100);
    expect(computeWeaponDisplayDps("PulseRifle")).toBe(111);
    expect(computeWeaponDisplayDps("GrenadeLauncher")).toBe(48);
    expect(computeWeaponDisplayDps("ElectricBeam")).toBe(73);
    expect(computeWeaponDisplayDps("Flamethrower")).toBe(48);
  });
});

describe("WeaponSfx resolution and pitch jitter", () => {
  it("resolves distinct pitches for stable WeaponIds and Spanish display names", () => {
    expect(resolveWeaponPitch("PlasmaGun")).toBe(520);
    expect(resolveWeaponPitch("PulseRifle")).toBe(880);
    expect(resolveWeaponPitch("GrenadeLauncher")).toBe(200);
    expect(resolveWeaponPitch("Granada")).toBe(200);
    expect(resolveWeaponPitch("Flamethrower")).toBe(160);
    expect(resolveWeaponPitch("Lanzallamas")).toBe(160);
    expect(resolveWeaponPitch("ElectricBeam")).toBe(1100);
    expect(resolveWeaponPitch("Eléctrico")).toBe(1100);
  });

  it("identifies all electric keys for throttling", () => {
    expect(isElectricWeaponKey("ElectricBeam")).toBe(true);
    expect(isElectricWeaponKey("Electric")).toBe(true);
    expect(isElectricWeaponKey("Eléctrico")).toBe(true);
    expect(isElectricWeaponKey("PlasmaGun")).toBe(false);
  });

  it("applies symmetric ±7% pitch variation around base frequency", () => {
    expect(applyPitchJitter(1000, 0, 0.07)).toBeCloseTo(930, 4);
    expect(applyPitchJitter(1000, 0.5, 0.07)).toBeCloseTo(1000, 4);
    expect(applyPitchJitter(1000, 1, 0.07)).toBeCloseTo(1070, 4);
  });
});
