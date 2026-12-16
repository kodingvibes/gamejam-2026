import { describe, expect, it } from "vitest";
import { HOT_SWAP } from "../../src/core/Constants";
import { HotSwap } from "../../src/systems/HotSwap";

describe("HotSwap", () => {
  it("activates on first weapon switch and boosts a single discrete shot", () => {
    const hotSwap = new HotSwap();
    expect(hotSwap.isReady(200)).toBe(true);
    expect(hotSwap.isBuffActive(200)).toBe(false);

    expect(hotSwap.onWeaponSwitched(200)).toBe(true);
    expect(hotSwap.totalActivations).toBe(1);
    expect(hotSwap.isBuffActive(200)).toBe(true);
    expect(hotSwap.getCooldownRemainingMs(200)).toBe(HOT_SWAP.COOLDOWN_MS);

    const boostedShot = hotSwap.consumeForShot(400, false);
    expect(boostedShot).toEqual({
      boosted: true,
      damageMultiplier: 1 + HOT_SWAP.DAMAGE_BONUS,
      knockbackMultiplier: 1 + HOT_SWAP.KNOCKBACK_BONUS,
    });
    expect(hotSwap.isBuffActive(400)).toBe(false);

    const followUp = hotSwap.consumeForShot(450, false);
    expect(followUp).toEqual({
      boosted: false,
      damageMultiplier: 1,
      knockbackMultiplier: 1,
    });
  });

  it("grants 600 ms continuous boost for ElectricBeam ticks", () => {
    const hotSwap = new HotSwap();
    expect(hotSwap.onWeaponSwitched(200)).toBe(true);

    const firstTick = hotSwap.consumeForShot(300, true);
    expect(firstTick.boosted).toBe(true);
    expect(firstTick.damageMultiplier).toBeCloseTo(1.35, 4);

    const midTick = hotSwap.consumeForShot(650, true);
    expect(midTick.boosted).toBe(true);
    expect(hotSwap.isBuffActive(650)).toBe(true);

    const expiredTick = hotSwap.consumeForShot(900, true);
    expect(expiredTick).toEqual({
      boosted: false,
      damageMultiplier: 1,
      knockbackMultiplier: 1,
    });
    expect(hotSwap.isBuffActive(900)).toBe(false);
  });

  it("expires unused window after 1500 ms and blocks re-trigger until cooldown finishes", () => {
    const hotSwap = new HotSwap();
    expect(hotSwap.onWeaponSwitched(200)).toBe(true);
    expect(hotSwap.isBuffActive(200 + HOT_SWAP.WINDOW_MS - 1)).toBe(true);
    expect(hotSwap.isBuffActive(200 + HOT_SWAP.WINDOW_MS)).toBe(false);

    expect(hotSwap.consumeForShot(200 + HOT_SWAP.WINDOW_MS, false).boosted).toBe(
      false,
    );

    // Switching before 2500 ms cooldown cancels any prior window and does not boost.
    expect(hotSwap.onWeaponSwitched(200 + HOT_SWAP.COOLDOWN_MS - 1)).toBe(false);
    expect(hotSwap.totalActivations).toBe(1);
    expect(hotSwap.consumeForShot(200 + HOT_SWAP.COOLDOWN_MS - 1, false).boosted).toBe(
      false,
    );

    // Ready again at 2700 ms.
    expect(hotSwap.onWeaponSwitched(200 + HOT_SWAP.COOLDOWN_MS)).toBe(true);
    expect(hotSwap.totalActivations).toBe(2);
    expect(hotSwap.consumeForShot(200 + HOT_SWAP.COOLDOWN_MS + 50, false).boosted).toBe(
      true,
    );
  });

  it("cancels unconsumed buff if switching again during cooldown", () => {
    const hotSwap = new HotSwap();
    expect(hotSwap.onWeaponSwitched(1000)).toBe(true);
    expect(hotSwap.isBuffActive(1200)).toBe(true);

    expect(hotSwap.onWeaponSwitched(1300)).toBe(false);
    expect(hotSwap.isBuffActive(1300)).toBe(false);
    expect(hotSwap.consumeForShot(1350, false).boosted).toBe(false);
  });
});
