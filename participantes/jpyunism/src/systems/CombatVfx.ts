import Phaser from "phaser";
import type { Enemy } from "../entities/Enemy";
import type { Player } from "../entities/Player";
import { COLOR, FX } from "../core/Constants";
import { col, font, theme } from "../core/Theme";

/**
 * Owns short-lived combat particles and hit flashes. Every decorative object
 * is tracked and capped so sustained fire cannot grow the display list
 * without bound. This class never changes combat math.
 */
export class CombatVfx {
  private readonly particles = new Set<Phaser.GameObjects.Arc>();
  private readonly transients = new Set<Phaser.GameObjects.GameObject>();
  private readonly tags = new Set<Phaser.GameObjects.Text>();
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

  public driftTrail(x: number, y: number, moveAngle: number): void {
    if (this.destroyed) {
      return;
    }
    const accent = col(theme().accent);
    for (let i = 0; i < 2; i++) {
      const spread = Phaser.Math.FloatBetween(-0.45, 0.45);
      this.particle(x, y, accent, 65, 150, moveAngle + Math.PI + spread);
    }
  }

  public nearMissBurst(x: number, y: number): void {
    if (this.destroyed) {
      return;
    }
    const color = col(theme().accent3);
    for (let i = 0; i < 6; i++) {
      this.particle(x, y, color, 110, 210);
    }
  }

  public hotSwapFlash(player: Player): void {
    if (this.destroyed || !player.active) {
      return;
    }
    const color = col(theme().accent2);
    for (let i = 0; i < 4; i++) {
      this.particle(player.x, player.y, color, 85, 160);
    }
  }

  public combustionBurst(x: number, y: number, radius: number): void {
    if (this.destroyed) {
      return;
    }
    const wave = this.scene.add.circle(
      x,
      y,
      radius * 0.45,
      col(theme().explosion),
      0.35,
    );
    wave.setStrokeStyle(2.5, col(theme().projFire), 0.95);
    wave.setDepth(11);
    this.transients.add(wave);
    this.scene.tweens.add({
      targets: wave,
      radius,
      alpha: 0,
      duration: 220,
      ease: "Quad.easeOut",
      onComplete: () => {
        this.transients.delete(wave);
        if (wave.active) {
          wave.destroy();
        }
      },
    });
    const color = col(theme().projFire);
    for (let i = 0; i < 6; i++) {
      this.particle(x, y, color, 110, 200);
    }
  }

  public arcChain(fromX: number, fromY: number, toX: number, toY: number): void {
    if (this.destroyed) {
      return;
    }
    const gfx = this.scene.add.graphics();
    gfx.setDepth(13);
    const midX = (fromX + toX) / 2 + Phaser.Math.Between(-10, 10);
    const midY = (fromY + toY) / 2 + Phaser.Math.Between(-10, 10);
    gfx.lineStyle(4, col(theme().projPulse), 0.35);
    gfx.beginPath();
    gfx.moveTo(fromX, fromY);
    gfx.lineTo(midX, midY);
    gfx.lineTo(toX, toY);
    gfx.strokePath();
    gfx.lineStyle(1.8, COLOR.WHITE_HEX, 0.95);
    gfx.beginPath();
    gfx.moveTo(fromX, fromY);
    gfx.lineTo(midX, midY);
    gfx.lineTo(toX, toY);
    gfx.strokePath();

    this.transients.add(gfx);
    this.scene.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 140,
      onComplete: () => {
        this.transients.delete(gfx);
        if (gfx.active) {
          gfx.destroy();
        }
      },
    });

    const color = col(theme().projPulse);
    for (let i = 0; i < 2; i++) {
      this.particle(toX, toY, color, 70, 140);
    }
  }

  public floatingTag(
    x: number,
    y: number,
    label: string,
    colorHex: string,
  ): void {
    if (this.destroyed || this.tags.size >= FX.MAX_FLOATING_TAGS) {
      return;
    }
    const tag = this.scene.add
      .text(x, y - 14, label, {
        fontFamily: font("ui"),
        fontSize: "12px",
        fontStyle: "bold",
        color: colorHex,
        stroke: "#060812",
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(22);
    this.tags.add(tag);
    this.scene.tweens.add({
      targets: tag,
      y: y - 34,
      alpha: 0,
      duration: FX.FLOATING_TAG_DURATION_MS,
      ease: "Quad.easeOut",
      onComplete: () => {
        this.tags.delete(tag);
        if (tag.active) {
          tag.destroy();
        }
      },
    });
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
    for (const obj of this.transients) {
      this.scene.tweens.killTweensOf(obj);
      obj.destroy();
    }
    this.transients.clear();
    for (const tag of this.tags) {
      this.scene.tweens.killTweensOf(tag);
      tag.destroy();
    }
    this.tags.clear();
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
