import type Phaser from "phaser";
import { ELEMENTAL, EVOLUTION, WEAPON } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Enemy } from "../entities/Enemy";
import { Weapon, computeEffectiveShotStats, spawnWeaponProjectile, type WeaponFireModifiers } from "./Weapon";

export interface FireZoneOptions {
  radiusScale?: number;
  napalm?: boolean;
  durationMultiplier?: number;
}

/**
 * Flamethrower — area denial primer applying Quemadura on direct hits and
 * inside persistent Zonas Ígneas spawned on hit, obstacle impact, or max range.
 */
export class Flamethrower extends Weapon {
  private readonly projectileSpeed: number = WEAPON.FLAMETHROWER.speed;

  constructor() {
    super(
      "Flamethrower",
      "Lanzallamas",
      WEAPON.FLAMETHROWER.damage,
      WEAPON.FLAMETHROWER.cooldownMs,
      WEAPON.FLAMETHROWER.range,
      WEAPON.FLAMETHROWER.knockback,
    );
  }

  public fire(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    modifiers?: WeaponFireModifiers,
  ): void {
    const projectiles =
      (scene.data.get("projectileGroup") as
        | Phaser.Physics.Arcade.Group
        | undefined) ??
      (scene as unknown as { projectiles?: Phaser.Physics.Arcade.Group })
        .projectiles;
    if (!projectiles) return;

    const evolutions = modifiers?.evolutions;
    const napalm = evolutions?.has("evo-flame-napalm") ?? false;
    const jet = evolutions?.has("evo-flame-jet") ?? false;
    const { damage: effectiveDamage, knockback: effectiveKnockback } =
      computeEffectiveShotStats(this, modifiers);

    const proj = spawnWeaponProjectile({
      scene,
      projectiles,
      weaponId: this.id,
      textureKey: texKey("projectile-fire"),
      x,
      y,
      angle,
      speed: this.projectileSpeed,
      damage: effectiveDamage,
      knockback: effectiveKnockback,
      range: this.range,
      radius: 7,
      kind: "fire",
      trailColor: col(napalm ? theme().accent : theme().projFire),
      trailRadius: 6,
      trailAlpha: 0.5,
      trailScale: 2.2,
      trailDurationMs: 200,
    });
    if (!proj) return;

    const zoneTickDamage = Math.max(
      1,
      Math.round(effectiveDamage * WEAPON.FLAMETHROWER.zoneTickRatio),
    );
    const burnTickDamage = Math.max(
      1,
      Math.round(
        ELEMENTAL.BURN_TICK_DAMAGE * (effectiveDamage / this.defaultDamage),
      ),
    );
    proj.setData("zoneTickDamage", zoneTickDamage);
    proj.setData("burnTickDamage", burnTickDamage);
    proj.setData("zoneSpawned", false);
    proj.setData("napalmEvolution", napalm);
    proj.setData("jetEvolution", jet);
    proj.setData("jetZonesSpawned", 0);
    proj.setData("lastJetZoneX", x);
    proj.setData("lastJetZoneY", y);
    proj.setData(
      "elementalDurationMultiplier",
      modifiers?.elementalDurationMultiplier ?? 1,
    );
    if (jet) {
      proj.setData("inherentPierces", EVOLUTION.FLAME_JET_PIERCE_BONUS);
    }
  }

  /**
   * Spawns the persistent fire zone visual + damage/Quemadura loop at the
   * given world position. Called by GameScene on impact or max range.
   */
  public static spawnFireZone(
    scene: Phaser.Scene,
    ex: number,
    ey: number,
    tickDamage: number = WEAPON.FLAMETHROWER.tickDamage,
    burnTickDamage: number = ELEMENTAL.BURN_TICK_DAMAGE,
    options: FireZoneOptions = {},
  ): void {
    const napalm = options.napalm === true;
    const radiusScale =
      (options.radiusScale ?? 1) *
      (napalm ? EVOLUTION.FLAME_NAPALM_RADIUS_MULT : 1);
    const radius = Math.round(WEAPON.FLAMETHROWER.zoneRadius * radiusScale);
    const durationMs =
      WEAPON.FLAMETHROWER.zoneDurationMs +
      (napalm ? EVOLUTION.FLAME_NAPALM_EXTRA_DURATION_MS : 0);
    const fillColor = col(napalm ? theme().accent : theme().explosion);
    const ringColor = col(napalm ? theme().accent : theme().explosionRing);
    const burnDurMult = options.durationMultiplier ?? 1;

    const fx = scene.add.circle(ex, ey, radius, fillColor, 0.42);
    fx.setStrokeStyle(2, ringColor, 0.85);

    const currentActive = (scene.data.get("activeFireZones") as number | undefined) ?? 0;
    scene.data.set("activeFireZones", currentActive + 1);
    let decremented = false;
    const releaseZoneCount = (): void => {
      if (decremented) return;
      decremented = true;
      const nowActive = (scene.data.get("activeFireZones") as number | undefined) ?? 0;
      scene.data.set("activeFireZones", Math.max(0, nowActive - 1));
    };
    fx.once("destroy", releaseZoneCount);

    // Pulsing tween
    scene.tweens.add({
      targets: fx,
      radius: radius * 1.15,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    // Fade out at the end of the zone's lifetime
    scene.tweens.add({
      targets: fx,
      alpha: 0,
      duration: durationMs,
      onComplete: () => {
        if (fx.active) {
          fx.destroy();
        }
      },
    });

    // Damage tick loop — tracked on scene data so shutdown() can clean it up.
    const timer = scene.time.addEvent({
      delay: WEAPON.FLAMETHROWER.tickIntervalMs,
      callback: () => {
        if (!fx.active) {
          timer.remove(false);
          return;
        }
        const enemyGroup = scene.data.get("enemyGroup") as
          | Phaser.Physics.Arcade.Group
          | undefined;
        const children = (enemyGroup?.getChildren() ?? []) as Enemy[];
        const now = scene.time.now;
        for (const enemy of children) {
          if (!enemy.isAlive) {
            continue;
          }
          const dx = enemy.x - ex;
          const dy = enemy.y - ey;
          if (dx * dx + dy * dy <= radius * radius) {
            enemy.takeDamage(tickDamage);
            if (enemy.isAlive) {
              enemy.applyBurn(now, burnTickDamage, burnDurMult);
              if (napalm) {
                enemy.applySlow(
                  EVOLUTION.FLAME_NAPALM_SLOW_MULT,
                  now + EVOLUTION.FLAME_NAPALM_SLOW_MS,
                );
              }
            }
          }
        }
      },
      callbackScope: scene,
      loop: true,
    });
    // Track timer for cleanup on scene shutdown
    const timers: Phaser.Time.TimerEvent[] = scene.data.get("fireZoneTimers") ?? [];
    timers.push(timer);
    scene.data.set("fireZoneTimers", timers);
  }
}
