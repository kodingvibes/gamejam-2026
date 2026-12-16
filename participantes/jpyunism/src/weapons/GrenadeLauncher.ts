import type Phaser from "phaser";
import { EVOLUTION, WEAPON } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Enemy } from "../entities/Enemy";
import { isPointClearOfObstacles, type Aabb } from "../systems/LineOfSight";
import { Weapon, computeEffectiveShotStats, spawnWeaponProjectile, type WeaponFireModifiers } from "./Weapon";

/**
 * GrenadeLauncher — heavy AoE launcher that explodes on contact (or on
 * fuse expiry), detonating statuses with high knockback across the blast radius.
 */
export class GrenadeLauncher extends Weapon {
  private readonly projectileSpeed: number = WEAPON.GRENADE.speed;

  constructor() {
    super(
      "GrenadeLauncher",
      "Granada",
      WEAPON.GRENADE.damage,
      WEAPON.GRENADE.cooldownMs,
      WEAPON.GRENADE.range,
      WEAPON.GRENADE.knockback,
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
    const { damage, knockback } = computeEffectiveShotStats(this, modifiers);

    const proj = spawnWeaponProjectile({
      scene,
      projectiles,
      weaponId: this.id,
      textureKey: texKey("projectile-grenade"),
      x,
      y,
      angle,
      speed: this.projectileSpeed,
      damage,
      knockback,
      range: this.range,
      radius: 7,
      kind: "grenade",
      trailColor: col(theme().projGrenade),
      trailRadius: 6,
      trailAlpha: 0.5,
      trailScale: 2.2,
      trailDurationMs: 220,
    });

    if (!proj) {
      return;
    }

    proj.setData("exploded", false);
    proj.setData("clusterEvolution", evolutions?.has("evo-grenade-cluster") ?? false);
    proj.setData("gravityEvolution", evolutions?.has("evo-grenade-gravity") ?? false);
    proj.setData("gravityPulling", false);

    // Fuse: explode after configured fuse delay only if no contact has happened first.
    scene.time.delayedCall(WEAPON.GRENADE.fuseMs, () => {
      GrenadeLauncher.explode(scene, proj);
    });
  }

  /**
   * Triggers the AoE explosion at the projectile's current position. Safe to
   * call multiple times (first call wins, subsequent calls are no-ops).
   */
  public static explode(
    scene: Phaser.Scene,
    proj: Phaser.Physics.Arcade.Image,
  ): void {
    if (!proj.active || proj.getData("exploded") === true || proj.getData("gravityPulling") === true) {
      return;
    }

    const ex = proj.x;
    const ey = proj.y;
    const damage = (proj.getData("damage") as number | undefined) ?? 0;
    const knockback =
      (proj.getData("knockback") as number | undefined) ??
      WEAPON.GRENADE.knockback;
    const cluster = proj.getData("clusterEvolution") === true;
    const gravity = proj.getData("gravityEvolution") === true;

    if (gravity) {
      proj.setData("gravityPulling", true);
      proj.disableBody(true, false);
      proj.setVisible(false);

      const gravR = EVOLUTION.GRENADE_GRAVITY_RADIUS_PX;
      const vortex = scene.add.circle(ex, ey, gravR, col(theme().accent), 0.18);
      vortex.setStrokeStyle(2, col(theme().accent), 0.75);
      scene.tweens.add({
        targets: vortex,
        radius: 14,
        alpha: 0.45,
        duration: EVOLUTION.GRENADE_GRAVITY_DURATION_MS,
        onComplete: () => {
          if (vortex.active) vortex.destroy();
        },
      });

      const enemyGroup = scene.data.get("enemyGroup") as Phaser.Physics.Arcade.Group | undefined;
      const pillarAabbs = (scene.data.get("pillarAabbs") as Aabb[] | undefined) ?? [];
      const bounds = scene.physics.world.bounds;
      const enemies = ((enemyGroup?.getChildren() ?? []) as Enemy[]).filter((e) => e.isAlive);
      for (const enemy of enemies) {
        const dx = ex - enemy.x;
        const dy = ey - enemy.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4 && dist <= gravR) {
          const pull = Math.min(dist - 4, EVOLUTION.GRENADE_GRAVITY_PULL_PX);
          const nx = enemy.x + (dx / dist) * pull;
          const ny = enemy.y + (dy / dist) * pull;
          if (isPointClearOfObstacles(nx, ny, 14, bounds.width, bounds.height, 8, pillarAabbs)) {
            enemy.setPosition(nx, ny);
          }
        }
      }

      scene.time.delayedCall(EVOLUTION.GRENADE_GRAVITY_DURATION_MS, () => {
        if (!scene.scene.isActive("GameScene")) {
          return;
        }
        proj.setData("exploded", true);
        GrenadeLauncher.detonateAt(scene, ex, ey, WEAPON.GRENADE.explosionRadius, damage, knockback);
        if (cluster) {
          GrenadeLauncher.spawnClusters(scene, ex, ey, damage, knockback);
        }
        if (proj.active) {
          proj.setActive(false);
          proj.destroy();
        }
      });
      return;
    }

    proj.setData("exploded", true);
    GrenadeLauncher.detonateAt(
      scene,
      ex,
      ey,
      WEAPON.GRENADE.explosionRadius,
      damage,
      knockback,
    );
    if (cluster) {
      GrenadeLauncher.spawnClusters(scene, ex, ey, damage, knockback);
    }

    if (proj.active) {
      proj.disableBody(true, false);
      proj.setActive(false);
      proj.setVisible(false);
      proj.destroy();
    }
  }

  private static spawnClusters(
    scene: Phaser.Scene,
    ex: number,
    ey: number,
    damage: number,
    knockback: number,
  ): void {
    const clusterDamage =
      Math.round(damage * EVOLUTION.GRENADE_CLUSTER_DAMAGE_RATIO * 100) / 100;
    scene.time.delayedCall(120, () => {
      if (!scene.scene.isActive("GameScene")) {
        return;
      }
      for (let i = 0; i < EVOLUTION.GRENADE_CLUSTER_COUNT; i++) {
        const angle = (i * Math.PI * 2) / EVOLUTION.GRENADE_CLUSTER_COUNT;
        const cx = ex + Math.cos(angle) * EVOLUTION.GRENADE_CLUSTER_OFFSET_PX;
        const cy = ey + Math.sin(angle) * EVOLUTION.GRENADE_CLUSTER_OFFSET_PX;
        GrenadeLauncher.detonateAt(
          scene,
          cx,
          cy,
          EVOLUTION.GRENADE_CLUSTER_RADIUS_PX,
          clusterDamage,
          Math.round(knockback * 0.5),
        );
      }
    });
  }

  private static detonateAt(
    scene: Phaser.Scene,
    ex: number,
    ey: number,
    radius: number,
    damage: number,
    knockback: number,
  ): void {
    const fx = scene.add.circle(ex, ey, radius, col(theme().explosion), 0.7);
    fx.setStrokeStyle(3, col(theme().explosionRing), 1);
    scene.tweens.add({
      targets: fx,
      radius: radius * 1.4,
      alpha: 0,
      duration: 300,
      onComplete: () => {
        if (fx.active) {
          fx.destroy();
        }
      },
    });

    const enemyGroup = scene.data.get("enemyGroup") as
      | Phaser.Physics.Arcade.Group
      | undefined;
    const children = ((enemyGroup?.getChildren() ?? []) as Enemy[]).filter(
      (enemy) => enemy.isAlive,
    );
    const resolveDetonatorHit = scene.data.get("resolveDetonatorHit") as
      | ((
          enemy: Enemy,
          hitDamage: number,
          hitKnockback: number,
          impactAngle: number,
        ) => void)
      | undefined;

    for (const enemy of children) {
      if (!enemy.isAlive) {
        continue;
      }
      const dx = enemy.x - ex;
      const dy = enemy.y - ey;
      if (dx * dx + dy * dy <= radius * radius) {
        if (resolveDetonatorHit) {
          resolveDetonatorHit(enemy, damage, knockback, Math.atan2(dy, dx));
        } else {
          enemy.takeDamage(damage);
        }
      }
    }
  }
}
