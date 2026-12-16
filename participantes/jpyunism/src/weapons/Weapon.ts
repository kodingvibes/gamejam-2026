import type Phaser from "phaser";
import { WEAPON } from "../core/Constants";

export type WeaponId =
  | "PlasmaGun"
  | "PulseRifle"
  | "GrenadeLauncher"
  | "ElectricBeam"
  | "Flamethrower";

export interface WeaponFireModifiers {
  damageMultiplier?: number;
  knockbackMultiplier?: number;
  isExtraCopy?: boolean;
  evolutions?: ReadonlySet<string>;
  elementalDurationMultiplier?: number;
  globalDamageMultiplier?: number;
}

export interface ProjectileInitParams {
  scene: Phaser.Scene;
  projectiles: Phaser.Physics.Arcade.Group;
  weaponId: WeaponId;
  textureKey: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  damage: number;
  knockback: number;
  range: number;
  radius: number;
  kind: string;
  trailColor: number;
  trailRadius: number;
  trailAlpha: number;
  trailScale: number;
  trailDurationMs: number;
}

/**
 * Computes the real effective DPS shown in the weapon selection menu directly
 * from `Constants.ts`, accounting for multi-pellet bursts and fire-zone DoT.
 */
export function computeWeaponDisplayDps(id: WeaponId): number {
  switch (id) {
    case "PlasmaGun":
      return Math.round((WEAPON.PLASMA.damage * 1000) / WEAPON.PLASMA.cooldownMs);
    case "PulseRifle":
      return Math.round(
        (WEAPON.PULSE.pellets * WEAPON.PULSE.damage * 1000) /
          WEAPON.PULSE.cooldownMs,
      );
    case "GrenadeLauncher":
      return Math.round((WEAPON.GRENADE.damage * 1000) / WEAPON.GRENADE.cooldownMs);
    case "ElectricBeam":
      return Math.round((WEAPON.ELECTRIC.damage * 1000) / WEAPON.ELECTRIC.cooldownMs);
    case "Flamethrower": {
      const zoneTick = Math.max(
        1,
        Math.round(WEAPON.FLAMETHROWER.damage * WEAPON.FLAMETHROWER.zoneTickRatio),
      );
      const directDps = (WEAPON.FLAMETHROWER.damage * 1000) / WEAPON.FLAMETHROWER.cooldownMs;
      const tickDps = (zoneTick * 1000) / WEAPON.FLAMETHROWER.tickIntervalMs;
      return Math.round(directDps + tickDps);
    }
  }
}

/**
 * Shared setup for physics projectiles fired by player weapons.
 * Ensures velocity, radius, hit-deduplication set, and rebound metadata are uniform.
 */
export function spawnWeaponProjectile(
  params: ProjectileInitParams,
): Phaser.Physics.Arcade.Image | undefined {
  const proj = params.projectiles.get(
    params.x,
    params.y,
    params.textureKey,
  ) as Phaser.Physics.Arcade.Image | undefined;

  if (!proj) {
    return undefined;
  }

  const vx = Math.cos(params.angle) * params.speed;
  const vy = Math.sin(params.angle) * params.speed;

  proj.setActive(true);
  proj.setVisible(true);
  proj.setTexture(params.textureKey);
  proj.setPosition(params.x, params.y);
  proj.setData("weaponId", params.weaponId);
  proj.setData("damage", params.damage);
  proj.setData("knockback", params.knockback);
  proj.setData("source", "weapon");
  proj.setData("originX", params.x);
  proj.setData("originY", params.y);
  proj.setData("range", params.range);
  proj.setData("kind", params.kind);
  proj.setData("vx", vx);
  proj.setData("vy", vy);
  proj.setData("speed", params.speed);
  proj.setData("radius", params.radius);
  proj.setData("hitEnemies", new Set<object>());
  proj.setData("bouncesRemaining", undefined);
  proj.setData("piercesRemaining", undefined);
  proj.setData("inherentPierces", 0);

  const body = proj.body as Phaser.Physics.Arcade.Body;
  body.enable = true;
  body.reset(params.x, params.y);
  body.setVelocity(vx, vy);
  body.setCollideWorldBounds(true);

  const trail = params.scene.add.circle(
    params.x,
    params.y,
    params.trailRadius,
    params.trailColor,
    params.trailAlpha,
  );
  params.scene.tweens.add({
    targets: trail,
    alpha: 0,
    scale: params.trailScale,
    duration: params.trailDurationMs,
    onComplete: () => {
      if (trail.active) {
        trail.destroy();
      }
    },
  });

  return proj;
}

export function computeEffectiveShotStats(
  weapon: Pick<Weapon, "damage" | "knockback">,
  modifiers?: WeaponFireModifiers,
): { damage: number; knockback: number } {
  const dmgMult = modifiers?.damageMultiplier ?? 1;
  const kbMult = modifiers?.knockbackMultiplier ?? 1;
  return {
    damage: Math.round(weapon.damage * dmgMult * 100) / 100,
    knockback: Math.round(weapon.knockback * kbMult * 100) / 100,
  };
}

export abstract class Weapon {
  public readonly id: WeaponId;
  public readonly name: string;
  public readonly defaultDamage: number;
  /** Base damage. Power-ups (e.g. Damage Amp) can mutate this at runtime. */
  public damage: number;
  /** Base cooldown in ms. Power-ups (e.g. Cadence Boost) can mutate this. */
  public cooldown: number;
  public readonly range: number;
  public readonly knockback: number;
  public lastFiredAt: number = 0;

  constructor(
    id: WeaponId,
    name: string,
    damage: number,
    cooldown: number,
    range: number,
    knockback: number = 0,
  ) {
    this.id = id;
    this.name = name;
    this.defaultDamage = damage;
    this.damage = damage;
    this.cooldown = cooldown;
    this.range = range;
    this.knockback = knockback;
  }

  public canFire(time: number): boolean {
    return time - this.lastFiredAt >= this.cooldown;
  }

  public abstract fire(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    modifiers?: WeaponFireModifiers,
  ): void;

  public getDisplayName(): string {
    return this.name;
  }
}
