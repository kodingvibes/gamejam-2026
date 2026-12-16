import Phaser from "phaser";
import type { Enemy } from "../entities/Enemy";
import type { Player } from "../entities/Player";
import { COLOR, FX } from "../core/Constants";
import { col, theme } from "../core/Theme";

/**
 * Owns short-lived combat particles and hit flashes. Every decorative object
 * is tracked and capped so sustained fire cannot grow the display list
 * without bound. This class never changes combat math.
 */
export class CombatVfx {
  private readonly particles = new Set<Phaser.GameObjects.Arc>();
  private readonly flashTimers = new Map<Enemy, Phaser.Time.TimerEvent>();
  private spawnedCount = 0;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene) {}

  public get activeCount(): number {
    return this.particles.size;
  }

  /** Monotonic count used by E2E to prove the cap is exercised. */
  public get totalSpawned(): number {
    return this.spawnedCount;
  }

  public enemyHit(enemy: Enemy): void {
    if (this.destroyed || !enemy.active) {
      return;
    }

    const previous = this.flashTimers.get(enemy);
    previous?.remove(false);
    enemy.setTint(COLOR.WHITE_HEX);
    enemy.setTintMode(Phaser.TintModes.FILL);
    const timer = this.scene.time.delayedCall(FX.HIT_FLASH_MS, () => {
      this.flashTimers.delete(enemy);
      if (enemy.active) {
        enemy.setTintMode(Phaser.TintModes.MULTIPLY);
        enemy.setTint(enemy.tintColor);
      }
    });
    this.flashTimers.set(enemy, timer);

    for (let i = 0; i < FX.HIT_PARTICLES; i++) {
      this.particle(
        enemy.x,
        enemy.y,
        enemy.tintColor,
        FX.HIT_PARTICLE_SPEED,
        FX.HIT_LIFETIME_MS,
      );
    }
  }

  public enemyDeath(enemy: Enemy): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < FX.DEATH_PARTICLES; i++) {
      this.particle(
        enemy.x,
        enemy.y,
        enemy.tintColor,
        FX.DEATH_PARTICLE_SPEED,
        FX.DEATH_LIFETIME_MS,
      );
    }
  }

  public muzzle(player: Player, angle: number): void {
    if (this.destroyed || !player.active) {
      return;
    }
    const originX = player.x + Math.cos(angle) * FX.MUZZLE_OFFSET;
    const originY = player.y + Math.sin(angle) * FX.MUZZLE_OFFSET;
    for (let i = 0; i < FX.MUZZLE_PARTICLES; i++) {
      const spread = Phaser.Math.FloatBetween(
        -FX.MUZZLE_SPREAD_RAD,
        FX.MUZZLE_SPREAD_RAD,
      );
      this.particle(
        originX,
        originY,
        col(theme().projPulse),
        FX.MUZZLE_PARTICLE_SPEED,
        FX.MUZZLE_LIFETIME_MS,
        angle + spread,
      );
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    for (const timer of this.flashTimers.values()) {
      timer.remove(false);
    }
    this.flashTimers.clear();
    for (const particle of this.particles) {
      this.scene.tweens.killTweensOf(particle);
      particle.destroy();
    }
    this.particles.clear();
  }

  private particle(
    x: number,
    y: number,
    color: number,
    speed: number,
    lifetimeMs: number,
    forcedAngle?: number,
  ): void {
    if (this.particles.size >= FX.MAX_PARTICLES) {
      return;
    }
    const angle = forcedAngle ?? Phaser.Math.FloatBetween(0, Math.PI * 2);
    const distance = Phaser.Math.FloatBetween(speed * 0.45, speed);
    const particle = this.scene.add.circle(
      x,
      y,
      FX.PARTICLE_RADIUS,
      color,
      0.9,
    );
    particle.setDepth(12);
    this.particles.add(particle);
    this.spawnedCount += 1;

    this.scene.tweens.add({
      targets: particle,
      x: x + Math.cos(angle) * distance,
      y: y + Math.sin(angle) * distance,
      alpha: 0,
      scale: 0.35,
      duration: lifetimeMs,
      ease: "Quad.easeOut",
      onComplete: () => {
        this.particles.delete(particle);
        if (particle.active) {
          particle.destroy();
        }
      },
    });
  }
}
