import { describe, expect, it } from "vitest";
import { COMBO } from "../../src/core/Constants";
import { ComboTracker } from "../../src/systems/ComboTracker";

describe("ComboTracker — Racha", () => {
  it("climbs across all multiplier tiers (x1.0 to x3.0) and expires after window", () => {
    const combo = new ComboTracker();
    expect(combo.getState(1000).multiplier).toBe(1.0);

    for (let i = 0; i < 5; i++) combo.onKill(1000 + i * 100);
    expect(combo.getState(1500)).toMatchObject({ kills: 5, multiplier: 1.5 });

    for (let i = 5; i < 12; i++) combo.onKill(1500 + i * 50);
    expect(combo.getState(2200).multiplier).toBe(2.0);

    for (let i = 12; i < 22; i++) combo.onKill(2200 + i * 20);
    expect(combo.getState(2700).multiplier).toBe(2.5);

    for (let i = 22; i < 35; i++) combo.onKill(2700 + i * 10);
    expect(combo.getState(3100)).toMatchObject({ kills: 35, multiplier: 3.0 });

    const beforeExpiry = combo.getState(3040 + COMBO.WINDOW_MS - 1);
    expect(beforeExpiry.multiplier).toBe(3.0);

    const expired = combo.getState(3040 + COMBO.WINDOW_MS + 100);
    expect(expired).toMatchObject({ kills: 0, multiplier: 1.0, remainingMs: 0 });
  });

  it("drops 1 tier on Shield-only hit and resets completely on HP damage", () => {
    const combo = new ComboTracker();
    for (let i = 0; i < 14; i++) combo.onKill(1000);
    expect(combo.getState(1100).multiplier).toBe(2.0);

    // Shield absorbs full hit -> drop one tier (x2.0 -> x1.5, kills = 5).
    combo.onPlayerDamaged(0, 10, 1200);
    expect(combo.getState(1200)).toMatchObject({ kills: 5, multiplier: 1.5 });

    // Second shield-only hit drops x1.5 -> x1.0 without going below 1.0.
    combo.onPlayerDamaged(0, 8, 1300);
    expect(combo.getState(1300)).toMatchObject({ kills: 0, multiplier: 1.0 });

    // Rebuild combo and take HP damage -> immediate full reset.
    for (let i = 0; i < 12; i++) combo.onKill(2000);
    expect(combo.getState(2000).multiplier).toBe(2.0);
    combo.onPlayerDamaged(5, 0, 2100);
    expect(combo.getState(2100)).toMatchObject({ kills: 0, multiplier: 1.0, remainingMs: 0 });
  });

  it("extends active timer on Near-Miss capped at COMBO.WINDOW_MS", () => {
    const combo = new ComboTracker();
    for (let i = 0; i < 5; i++) combo.onKill(1000);
    // 3200 ms elapsed -> 800 ms left; +2500 ms extends to 3300 ms remaining.
    combo.onNearMiss(4200);
    expect(combo.getState(4200).remainingMs).toBe(3300);

    // Extending shortly after a kill caps at COMBO.WINDOW_MS (4000 ms).
    combo.onNearMiss(4250);
    expect(combo.getState(4250).remainingMs).toBe(COMBO.WINDOW_MS);
  });
});
