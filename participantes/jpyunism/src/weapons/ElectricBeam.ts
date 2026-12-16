import Phaser from "phaser";
import { EVOLUTION, WEAPON } from "../core/Constants";
import { col, theme } from "../core/Theme";
import { Enemy } from "../entities/Enemy";
import { selectArcChainTargets } from "../systems/ElementalStatus";
import { Weapon, computeEffectiveShotStats, type WeaponFireModifiers } from "./Weapon";

/**
 * ElectricBeam — continuous cone beam (range & ±12° cone) that primes
 * Electrificado (+20% damage taken) and applies light crowd-control knockback.
 */
export class ElectricBeam extends Weapon {
  private readonly coneRad: number = (WEAPON.ELECTRIC.coneDeg * Math.PI) / 180;
  private static readonly GRAPHICS_KEY = "electricBeamGraphics";

  constructor() {
    super(
      "ElectricBeam",
      "Eléctrico",
      WEAPON.ELECTRIC.damage,
      WEAPON.ELECTRIC.cooldownMs,
      WEAPON.ELECTRIC.range,
      WEAPON.ELECTRIC.knockback,
    );
  }

  public fire(
    scene: Phaser.Scene,
    x: number,
    y: number,
    angle: number,
    modifiers?: WeaponFireModifiers,
  ): void {
    let gfx = scene.data.get(ElectricBeam.GRAPHICS_KEY) as
      | Phaser.GameObjects.Graphics
      | undefined;
    if (!gfx) {
      gfx = scene.add.graphics();
      scene.data.set(ElectricBeam.GRAPHICS_KEY, gfx);
    }
    if (!modifiers?.isExtraCopy) {
      gfx.clear();
    }

    const evolutions = modifiers?.evolutions;
    const hasFork = evolutions?.has("evo-electric-fork") ?? false;
    const hasSurge = evolutions?.has("evo-electric-surge") ?? false;
    const durMult = modifiers?.elementalDurationMultiplier ?? 1;
    const globalDmgMult = modifiers?.globalDamageMultiplier ?? 1;

    const effectiveConeRad = hasFork
      ? (EVOLUTION.ELECTRIC_FORK_CONE_DEG * Math.PI) / 180
      : this.coneRad;

    const { damage: effectiveDamage, knockback: effectiveKnockback } =
      computeEffectiveShotStats(this, modifiers);
    const boosted = (modifiers?.damageMultiplier ?? 1) > 1;

    // Draw the beam line and a soft halo for legibility
    const endX = x + Math.cos(angle) * this.range;
    const endY = y + Math.sin(angle) * this.range;
    gfx.lineStyle(boosted ? 9 : 6, col(theme().projPulse), boosted ? 0.38 : 0.25);
    gfx.beginPath();
    gfx.moveTo(x, y);
    gfx.lineTo(endX, endY);
    gfx.strokePath();
    gfx.lineStyle(boosted ? 3 : 2, 0xffffff, 0.95);
    gfx.beginPath();
    gfx.moveTo(x, y);
    gfx.lineTo(endX, endY);
    gfx.strokePath();

    // Damage and electrify every enemy inside the cone
    const enemyGroup = scene.data.get("enemyGroup") as
      | Phaser.Physics.Arcade.Group
      | undefined;
    const children = (enemyGroup?.getChildren() ?? []) as Enemy[];
    const now = scene.time.now;
    let closestHit: Enemy | null = null;
    let closestDistSq = Infinity;

    for (const enemy of children) {
      if (!enemy.isAlive) {
        continue;
      }
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const distSq = dx * dx + dy * dy;
      const dist = Math.sqrt(distSq);
      if (dist > this.range) {
        continue;
      }
      const enemyAngle = dist < 0.0001 ? angle : Math.atan2(dy, dx);
      if (dist >= 0.0001) {
        let diff = Math.abs(Phaser.Math.Angle.Wrap(angle - enemyAngle));
        if (diff > Math.PI) {
          diff = Math.abs(Phaser.Math.Angle.Wrap(enemyAngle - angle));
        }
        if (diff > effectiveConeRad) {
          continue;
        }
      }

      if (distSq < closestDistSq) {
        closestDistSq = distSq;
        closestHit = enemy;
      }

      enemy.takeDamage(effectiveDamage);
      if (enemy.isAlive) {
        enemy.applyElectrified(now, durMult);
        enemy.applyKnockback(enemyAngle, effectiveKnockback, now);

        if (hasSurge) {
          enemy.electricSurgeHits += 1;
          if (enemy.electricSurgeHits >= EVOLUTION.ELECTRIC_SURGE_HITS) {
            enemy.electricSurgeHits = 0;
            const surgeDamage =
              Math.round(EVOLUTION.ELECTRIC_SURGE_DAMAGE * globalDmgMult * 100) /
              100;
            gfx.lineStyle(4, 0xffffff, 0.95);
            gfx.lineBetween(x, y, enemy.x, enemy.y);
            enemy.takeDamage(surgeDamage);
            if (enemy.isAlive) {
              enemy.applyKnockback(
                enemyAngle,
                EVOLUTION.ELECTRIC_SURGE_KNOCKBACK,
                now,
              );
            }
          }
        }
      }
    }

    if (hasFork && closestHit) {
      const forkTargets = selectArcChainTargets(
        closestHit.x,
        closestHit.y,
        closestHit,
        children,
        1,
        EVOLUTION.ELECTRIC_FORK_RADIUS_PX,
      );
      const forkTarget = forkTargets[0];
      if (forkTarget && forkTarget.isAlive) {
        const forkDamage =
          Math.round(effectiveDamage * EVOLUTION.ELECTRIC_FORK_DAMAGE_RATIO * 100) /
          100;
        gfx.lineStyle(3, col(theme().projPulse), 0.7);
        gfx.lineBetween(closestHit.x, closestHit.y, forkTarget.x, forkTarget.y);
        forkTarget.takeDamage(forkDamage);
        if (forkTarget.isAlive) {
          forkTarget.applyElectrified(now, durMult);
        }
      }
    }
  }
}
