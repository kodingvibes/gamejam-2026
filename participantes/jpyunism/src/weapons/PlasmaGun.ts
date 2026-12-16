import type Phaser from "phaser";
import { EVOLUTION, WEAPON } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Weapon, computeEffectiveShotStats, spawnWeaponProjectile, type WeaponFireModifiers } from "./Weapon";

/**
 * PlasmaGun — single precision medium-long range projectile that detonates
 * Quemadura and Electrificado statuses.
 */
export class PlasmaGun extends Weapon {
  private readonly projectileSpeed: number = WEAPON.PLASMA.speed;
  private shotCounter: number = 0;

  constructor() {
    super(
      "PlasmaGun",
      "Plasma",
      WEAPON.PLASMA.damage,
      WEAPON.PLASMA.cooldownMs,
      WEAPON.PLASMA.range,
      WEAPON.PLASMA.knockback,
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
    const photonic = evolutions?.has("evo-plasma-photonic") ?? false;
    const nova = evolutions?.has("evo-plasma-nova") ?? false;
    if (!modifiers?.isExtraCopy) {
      this.shotCounter += 1;
    }

    const { damage, knockback } = computeEffectiveShotStats(this, modifiers);
    const speed = photonic
      ? Math.round(this.projectileSpeed * EVOLUTION.PLASMA_PHOTONIC_SPEED_MULT)
      : this.projectileSpeed;

    const proj = spawnWeaponProjectile({
      scene,
      projectiles,
      weaponId: this.id,
      textureKey: texKey("projectile-plasma"),
      x,
      y,
      angle,
      speed,
      damage,
      knockback,
      range: this.range,
      radius: 5,
      kind: "plasma",
      trailColor: col(theme().projPlasma),
      trailRadius: 4,
      trailAlpha: 0.5,
      trailScale: 2,
      trailDurationMs: 180,
    });
    if (!proj) return;

    if (photonic) {
      proj.setData("inherentPierces", 1);
      proj.setData("heavyMultiplier", EVOLUTION.PLASMA_PHOTONIC_HEAVY_MULT);
    }
    if (
      nova &&
      !modifiers?.isExtraCopy &&
      this.shotCounter % EVOLUTION.PLASMA_NOVA_EVERY_N === 0
    ) {
      proj.setData("novaPulse", true);
    }
  }
}
