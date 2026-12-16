import type Phaser from "phaser";
import { EVOLUTION, WEAPON } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Weapon, computeEffectiveShotStats, spawnWeaponProjectile, type WeaponFireModifiers } from "./Weapon";

/**
 * PulseRifle — close-range 3-pellet burst in a ±11° cone. Fast cadence,
 * point-blank shredder, and close-range status detonator.
 */
export class PulseRifle extends Weapon {
  private readonly projectileSpeed: number = WEAPON.PULSE.speed;

  constructor() {
    super(
      "PulseRifle",
      "Pulse",
      WEAPON.PULSE.damage,
      WEAPON.PULSE.cooldownMs,
      WEAPON.PULSE.range,
      WEAPON.PULSE.knockback,
    );
  }

  public fire(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    modifiers?: WeaponFireModifiers,
  ): void {
    const projectiles = scene.data.get("projectileGroup") as
      | Phaser.Physics.Arcade.Group
      | undefined;
    if (!projectiles) return;

    const evolutions = modifiers?.evolutions;
    const saturation = evolutions?.has("evo-pulse-saturation") ?? false;
    const choke = evolutions?.has("evo-pulse-choke") ?? false;

    const pellets = saturation
      ? EVOLUTION.PULSE_SATURATION_PELLETS
      : WEAPON.PULSE.pellets;
    const spreadDeg = choke
      ? EVOLUTION.PULSE_CHOKE_SPREAD_DEG
      : WEAPON.PULSE.spreadDeg;
    const spreadRad = (spreadDeg * Math.PI) / 180;
    const speed = choke
      ? Math.round(this.projectileSpeed * EVOLUTION.PULSE_CHOKE_SPEED_MULT)
      : this.projectileSpeed;
    const range = choke
      ? Math.round(this.range * EVOLUTION.PULSE_CHOKE_RANGE_MULT)
      : this.range;

    const angles =
      pellets <= 1
        ? [angle]
        : Array.from(
            { length: pellets },
            (_, i) => angle + (-1 + (2 * i) / (pellets - 1)) * spreadRad,
          );
    const { damage, knockback: baseKnockback } = computeEffectiveShotStats(
      this,
      modifiers,
    );
    const knockback = saturation
      ? baseKnockback * EVOLUTION.PULSE_SATURATION_KNOCKBACK_MULT
      : baseKnockback;
    const trailColor = col(theme().projPulse);
    const textureKey = texKey("projectile-pulse");

    for (const a of angles) {
      spawnWeaponProjectile({
        scene,
        projectiles,
        weaponId: this.id,
        textureKey,
        x,
        y,
        angle: a,
        speed,
        damage,
        knockback,
        range,
        radius: 3,
        kind: "pulse",
        trailColor,
        trailRadius: 3,
        trailAlpha: 0.35,
        trailScale: 1.8,
        trailDurationMs: 140,
      });
    }
  }
}
