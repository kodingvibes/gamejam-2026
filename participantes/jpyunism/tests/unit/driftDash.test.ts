import { describe, expect, it } from "vitest";
import { DRIFT } from "../../src/core/Constants";
import { DriftDash, resolveDriftDirection } from "../../src/systems/DriftDash";

describe("resolveDriftDirection", () => {
  it("prefers normalized movement vector and falls back to last aim when stationary", () => {
    const diag = resolveDriftDirection({ x: 1, y: 1 }, { x: -1, y: 0 });
    expect(diag.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(diag.y).toBeCloseTo(Math.SQRT1_2, 6);

    const aimFallback = resolveDriftDirection({ x: 0, y: 0 }, { x: 0, y: -3 });
    expect(aimFallback).toEqual({ x: 0, y: -1 });

    expect(resolveDriftDirection({ x: 0, y: 0 }, { x: 0, y: 0 })).toEqual({ x: 1, y: 0 });
  });
});

describe("DriftDash state machine", () => {
  it("enforces active duration, i-frames window, velocity, and cooldown", () => {
    const dash = new DriftDash();
    expect(dash.requestDash(1_000, { x: 0, y: 1 }, { x: 1, y: 0 })).toBe(true);
    expect(dash.totalActivations).toBe(1);
    expect(dash.isActive(1_000)).toBe(true);
    expect(dash.isInvulnerable(1_000)).toBe(true);
    expect(dash.getDashVelocity(1_100)).toEqual({ x: 0, y: DRIFT.SPEED_PX_S });

    // Dash motion stops at 180ms while i-frames persist until 200ms.
    expect(dash.isActive(1_180)).toBe(false);
    expect(dash.getDashVelocity(1_180)).toBeNull();
    expect(dash.isInvulnerable(1_190)).toBe(true);
    expect(dash.isInvulnerable(1_200)).toBe(false);

    // Still on cooldown before 4000ms.
    expect(dash.requestDash(2_500, { x: 1, y: 0 }, { x: 1, y: 0 })).toBe(false);
    expect(dash.getCooldownRemainingMs(2_500)).toBe(1_500);

    // Ready again at 4000ms.
    expect(dash.requestDash(4_000, { x: 1, y: 0 }, { x: 0, y: 1 })).toBe(true);
    expect(dash.totalActivations).toBe(2);
  });

  it("buffers an early press within 140ms of cooldown end and drops older presses", () => {
    const dash = new DriftDash();
    expect(dash.requestDash(1_000, { x: 1, y: 0 }, { x: 1, y: 0 })).toBe(true);

    // Too early (> 140ms before ready at 4000ms).
    expect(dash.requestDash(3_800, { x: 0, y: 1 }, { x: 1, y: 0 })).toBe(false);
    expect(dash.tryConsumeBuffered(4_000, { x: 0, y: 1 }, { x: 1, y: 0 })).toBe(false);

    // Inside buffer window (80ms before ready).
    expect(dash.requestDash(3_920, { x: 0, y: -1 }, { x: 1, y: 0 })).toBe(false);
    expect(dash.tryConsumeBuffered(4_016, { x: 0, y: -1 }, { x: 1, y: 0 })).toBe(true);
    expect(dash.getDashVelocity(4_016)).toEqual({ x: 0, y: -DRIFT.SPEED_PX_S });
    // Consumed once.
    expect(dash.tryConsumeBuffered(4_032, { x: 0, y: -1 }, { x: 1, y: 0 })).toBe(false);
  });

  it("queues a dash so the next update resolves direction from fresh movement", () => {
    const dash = new DriftDash();
    expect(dash.queueRequest(1_000)).toBe(true);
    expect(dash.totalActivations).toBe(0);
    expect(dash.isActive(1_000)).toBe(false);

    // Next frame: movement pressed in the same frame as the dash request wins.
    expect(dash.tryConsumeBuffered(1_016, { x: 0, y: 1 }, { x: 1, y: 0 })).toBe(true);
    expect(dash.getDashVelocity(1_016)).toEqual({ x: 0, y: DRIFT.SPEED_PX_S });

    // Cannot queue again mid-dash.
    expect(dash.queueRequest(1_050)).toBe(false);

    // On cooldown it reports false but still buffers inside the window.
    expect(dash.queueRequest(3_920)).toBe(false);
    expect(dash.tryConsumeBuffered(4_016, { x: 1, y: 0 }, { x: 0, y: 1 })).toBe(true);
  });

  it("triggers Near-Miss once per dash when grazing a threat, refunding cooldown and granting shield", () => {
    const dash = new DriftDash();
    dash.requestDash(1_000, { x: 1, y: 0 }, { x: 1, y: 0 });

    // Too far away.
    const miss = dash.tryTriggerNearMiss(1_050, 100, 100, [{ x: 200, y: 100, radius: 10 }]);
    expect(miss.triggered).toBe(false);

    // Within 38px + 10px radius = 48px.
    const hit = dash.tryTriggerNearMiss(1_080, 100, 100, [{ x: 145, y: 100, radius: 10 }]);
    expect(hit).toEqual({
      triggered: true,
      cooldownRefundMs: DRIFT.NEAR_MISS_CD_REFUND_MS,
      shieldGain: DRIFT.NEAR_MISS_SHIELD_GAIN,
      comboExtendMs: DRIFT.NEAR_MISS_COMBO_EXTEND_MS,
    });
    expect(dash.nearMissCount).toBe(1);
    expect(dash.getCooldownRemainingMs(1_080)).toBe(3_000 - 80 - DRIFT.NEAR_MISS_CD_REFUND_MS);

    // Cannot trigger twice on the same dash.
    const second = dash.tryTriggerNearMiss(1_120, 100, 100, [{ x: 110, y: 100, radius: 10 }]);
    expect(second.triggered).toBe(false);
    expect(dash.nearMissCount).toBe(1);
  });
});
