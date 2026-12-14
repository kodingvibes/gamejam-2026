import { describe, expect, it } from "vitest";
import { ShooterAttack, SHOOTER_WINDUP_MS } from "../../src/entities/ShooterAttack";

describe("ShooterAttack", () => {
  it("charges for the windup and fires on the exact threshold", () => {
    const attack = new ShooterAttack();

    expect(attack.update(SHOOTER_WINDUP_MS - 1, true)).toBe("charging");
    expect(attack.update(1, true)).toBe("fire");
  });

  it("does not fire repeatedly after the shot", () => {
    const attack = new ShooterAttack();
    attack.update(SHOOTER_WINDUP_MS, true);

    expect(attack.update(0, true)).toBe("idle");
    expect(attack.update(0, true)).toBe("idle");
  });

  it("does not advance charge while attacks are blocked", () => {
    const attack = new ShooterAttack();
    attack.update(SHOOTER_WINDUP_MS - 1, true);

    expect(attack.update(SHOOTER_WINDUP_MS, false)).toBe("idle");
    expect(attack.update(1, true)).toBe("fire");
  });

  it("cancels a pending shot", () => {
    const attack = new ShooterAttack();
    attack.update(SHOOTER_WINDUP_MS - 1, true);
    attack.cancel();

    expect(attack.update(1, true)).toBe("charging");
    expect(attack.update(SHOOTER_WINDUP_MS - 1, true)).toBe("fire");
  });

  it("starts charging immediately when attacks become allowed", () => {
    const attack = new ShooterAttack();

    expect(attack.update(16, false)).toBe("idle");
    expect(attack.update(16, true)).toBe("charging");
  });
});
