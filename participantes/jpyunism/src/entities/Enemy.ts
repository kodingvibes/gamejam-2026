import Phaser from "phaser";
import { ELEMENTAL, ELITE, ENEMY, KNOCKBACK } from "../core/Constants";
import { col, theme } from "../core/Theme";
import { ElementalStatus } from "../systems/ElementalStatus";
import {
  computeSeparationOffset,
  computePillarSlideOffset,
} from "../systems/EnemySteering";
import type { Aabb } from "../systems/LineOfSight";
import {
  computeEliteDamageTaken,
  getEliteSpec,
  type EliteKind,
} from "./EliteModifier";

export interface LootDrop {
  coins: number;
  healChance: number;
}

export interface EnemyKilledPayload {
  x: number;
  y: number;
  enemy: Enemy;
}

/**
 * Base class for all enemy types. Handles HP, death, physics setup, tint,
 * and loot drop. Subclasses implement per-frame behavior via `update()`.
 */
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  public hp: number;
  public maxHp: number;
  public speed: number;
  public damage: number;
  public isAlive: boolean = true;
  public isElite: boolean = false;
  public eliteKind: EliteKind | null = null;
  public electricSurgeHits: number = 0;
  public readonly elemental: ElementalStatus = new ElementalStatus();
  protected knockbackResistance: number = 1;
  private difficultyApplied: boolean = false;
  private knockbackVx: number = 0;
  private knockbackVy: number = 0;
  private knockbackUntilMs: number = -Infinity;
  private slowMultiplier: number = 1;
  private slowUntilMs: number = -Infinity;
  private statusFx: Phaser.GameObjects.Graphics | null = null;
  private eliteFx: Phaser.GameObjects.Graphics | null = null;

  /**
   * Ambient glow circle drawn behind the sprite. Owned by the enemy so it
   * dies with it — GameScene only repositions the glow each frame and
   * destroys it when `isAlive` flips false.
   */
  public glow: Phaser.GameObjects.Arc | null = null;
  public tintColor!: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture: string,
    hp: number,
    speed: number,
    damage: number,
    tintColor: number,
  ) {
    super(scene, x, y, texture);
    this.tintColor = tintColor;

    this.maxHp = hp;
    this.hp = hp;
    this.speed = speed;
    this.damage = damage;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(20, 20);
    body.setCollideWorldBounds(true);

    this.setTint(tintColor);

    // Ambient colored glow. Sized by half the texture footprint so Tanks
    // don't end up looking like a tiny dot. Subtle (alpha 0.18) so it reads
    // as bloom without obscuring the silhouette of the enemy on top.
    const halfW = this.width > 0 ? this.width / 2 : 10;
    const halfH = this.height > 0 ? this.height / 2 : 10;
    const radius = Math.max(10, Math.max(halfW, halfH) + 4);
    this.glow = scene.add.circle(x, y, radius, tintColor, 0.18);
    this.glow.setDepth(this.depth - 1);
  }

  /** Scales max/current HP and speed once at spawn so resume cannot apply it twice. */
  public applyDifficulty(hpMultiplier: number, speedMultiplier: number = 1): void {
    if (this.difficultyApplied || !Number.isFinite(hpMultiplier)) {
      return;
    }
    this.difficultyApplied = true;
    this.maxHp = Math.round(this.maxHp * hpMultiplier);
    this.hp = this.maxHp;
    if (Number.isFinite(speedMultiplier) && speedMultiplier !== 1) {
      this.speed = Math.round(this.speed * speedMultiplier * 100) / 100;
    }
  }

  /** Promotes this enemy instance into a wave Elite with distinct modifier & aura. */
  public promoteToElite(kind: EliteKind): void {
    if (this.isElite || !this.isAlive) {
      return;
    }
    const spec = getEliteSpec(kind);
    this.isElite = true;
    this.eliteKind = kind;
    this.maxHp = Math.max(1, Math.round(this.maxHp * spec.hpMultiplier));
    this.hp = this.maxHp;
    this.speed = Math.round(this.speed * spec.speedMultiplier * 100) / 100;
    this.knockbackResistance *= spec.knockbackMultiplier;

    this.setScale(spec.scale);
    const body = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (body) {
      body.setSize(
        Math.round(body.width * spec.scale),
        Math.round(body.height * spec.scale),
        true,
      );
    }
    if (this.glow) {
      this.glow.setRadius(Math.round(this.glow.radius * spec.scale));
      this.glow.setAlpha(0.28);
    }
    this.renderEliteFx(this.scene?.time?.now ?? 0);
  }

  /**
   * Applies damage (scaled by Electrificado and Armored Elite resistance)
   * and triggers `die()` when HP drops to zero or below.
   */
  public takeDamage(amount: number): void {
    if (!this.isAlive) {
      return;
    }
    const now = this.scene?.time?.now ?? 0;
    const afterStatus = this.elemental.scaleDamageForStatus(amount, now);
    const finalDamage = computeEliteDamageTaken(
      this.eliteKind,
      afterStatus,
      this.hp,
      this.maxHp,
    );
    this.hp -= finalDamage;
    this.onDamaged();
    if (this.isElite) {
      this.renderEliteFx(now);
    }
    this.scene.events.emit("enemy-damaged", { enemy: this });
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  public applyBurn(
    nowMs: number,
    tickDamage: number = ELEMENTAL.BURN_TICK_DAMAGE,
    durationMultiplier: number = 1,
  ): void {
    if (!this.isAlive) {
      return;
    }
    this.elemental.applyBurn(nowMs, tickDamage, durationMultiplier);
    this.renderStatusFx(nowMs);
  }

  public applyElectrified(
    nowMs: number,
    durationMultiplier: number = 1,
  ): void {
    if (!this.isAlive) {
      return;
    }
    this.elemental.applyShock(nowMs, durationMultiplier);
    this.renderStatusFx(nowMs);
  }

  public applySlow(multiplier: number, untilMs: number): void {
    if (!this.isAlive) {
      return;
    }
    this.slowMultiplier = Math.max(0.25, Math.min(1, multiplier));
    this.slowUntilMs = Math.max(this.slowUntilMs, untilMs);
  }

  public getMoveSpeed(nowMs: number): number {
    return nowMs < this.slowUntilMs ? this.speed * this.slowMultiplier : this.speed;
  }

  public applyKnockback(angle: number, force: number, nowMs: number): void {
    if (!this.isAlive || force <= 0) {
      return;
    }
    const effectiveForce = force * this.knockbackResistance;
    this.knockbackVx = Math.cos(angle) * effectiveForce;
    this.knockbackVy = Math.sin(angle) * effectiveForce;
    this.knockbackUntilMs = nowMs + KNOCKBACK.DURATION_MS;
  }

  /**
   * Advances archetype movement, boids separation, Pillar tangential steering,
   * decayed knockback velocity, Burn DoT ticks, and status/Elite overlays.
   */
  public stepFrame(
    time: number,
    delta: number,
    playerX: number,
    playerY: number,
    neighbors?: readonly Enemy[],
    pillarAabbs?: readonly Aabb[],
  ): void {
    if (!this.isAlive) {
      this.destroyStatusFx();
      return;
    }

    this.update(time, delta, playerX, playerY);

    if (this.isAlive) {
      const body = this.body as Phaser.Physics.Arcade.Body | undefined;
      if (body && body.enable) {
        let vx = body.velocity.x;
        let vy = body.velocity.y;

        if (neighbors && neighbors.length > 1) {
          const sep = computeSeparationOffset(this, neighbors);
          vx += sep.vx;
          vy += sep.vy;
        }

        if (pillarAabbs && pillarAabbs.length > 0 && Math.hypot(vx, vy) > 4) {
          const slide = computePillarSlideOffset(
            this.x,
            this.y,
            vx,
            vy,
            pillarAabbs,
          );
          vx += slide.vx;
          vy += slide.vy;
        }

        if (time < this.knockbackUntilMs) {
          const decay = Math.max(
            0,
            (this.knockbackUntilMs - time) / KNOCKBACK.DURATION_MS,
          );
          vx += this.knockbackVx * decay;
          vy += this.knockbackVy * decay;
        }

        body.setVelocity(vx, vy);
      }
    }

    if (this.isAlive) {
      const burnDamage = this.elemental.consumeBurnDamage(time);
      if (burnDamage > 0) {
        this.takeDamage(burnDamage);
      }
    }

    if (this.isAlive) {
      this.renderStatusFx(time);
      if (this.isElite) {
        this.renderEliteFx(time);
      }
    } else {
      this.destroyStatusFx();
    }
  }

  private renderEliteFx(time: number): void {
    if (!this.isElite || !this.isAlive) {
      this.eliteFx?.clear();
      return;
    }
    if (!this.eliteFx) {
      this.eliteFx = this.scene.add.graphics();
      this.eliteFx.setDepth(this.depth + 2);
    }
    const g = this.eliteFx;
    g.clear();
    g.setPosition(this.x, this.y);
    const t = theme();
    const crownColor =
      this.eliteKind === "swift"
        ? col(t.accent)
        : this.eliteKind === "burst"
          ? col(t.coinDrop)
          : col(t.accent2);
    const pulse = 0.65 + 0.3 * Math.sin(time * 0.008);
    const ringR =
      Math.max(this.width || ENEMY.DEFAULT_BODY_SIZE, this.height || ENEMY.DEFAULT_BODY_SIZE) *
        0.58 *
        ELITE.SCALE +
      3;
    g.lineStyle(2, crownColor, pulse);
    g.strokeCircle(0, 0, ringR);

    // Compact overhead Elite HP bar
    const barW = 32;
    const barH = 4;
    const barY = -ringR - 8;
    const pct = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));
    g.fillStyle(col(t.xpBg), 0.85);
    g.fillRect(-barW / 2, barY, barW, barH);
    g.fillStyle(crownColor, 1);
    g.fillRect(-barW / 2, barY, barW * pct, barH);
  }

  private renderStatusFx(time: number): void {
    const burning = this.elemental.isBurning(time);
    const electrified = this.elemental.isElectrified(time);
    if (!burning && !electrified) {
      this.statusFx?.clear();
      return;
    }
    if (!this.statusFx) {
      this.statusFx = this.scene.add.graphics();
      this.statusFx.setDepth(this.depth + 1);
    }
    const gfx = this.statusFx;
    gfx.clear();
    gfx.setPosition(this.x, this.y);
    const footprint = Math.max(
      this.width || ENEMY.DEFAULT_BODY_SIZE,
      this.height || ENEMY.DEFAULT_BODY_SIZE,
    );
    const baseRadius = footprint * 0.58 + 3;
    if (burning) {
      gfx.lineStyle(2, col(theme().projFire), 0.8);
      gfx.strokeCircle(0, 0, baseRadius);
    }
    if (electrified) {
      gfx.lineStyle(1.5, col(theme().projPulse), 0.85);
      gfx.strokeCircle(0, 0, burning ? baseRadius + 3 : baseRadius);
    }
  }

  private destroyStatusFx(): void {
    if (this.statusFx?.active) {
      this.statusFx.destroy();
    }
    this.statusFx = null;
    if (this.eliteFx?.active) {
      this.eliteFx.destroy();
    }
    this.eliteFx = null;
  }

  /** Optional visual reaction hook for subclasses (e.g. a boss HP bar). */
  protected onDamaged(): void {}

  /** Releases subclass-owned combat visuals before the sprite is destroyed. */
  protected cleanupVisuals(): void {}

  public destroy(fromScene?: boolean): void {
    this.destroyStatusFx();
    this.cleanupVisuals();
    super.destroy(fromScene);
  }

  /**
   * Marks the enemy dead, disables its physics body, emits the
   * `enemy-killed` event with its world position, then fades and destroys
   * itself.
   */
  protected die(): void {
    if (!this.isAlive) {
      return;
    }
    this.isAlive = false;
    this.elemental.reset();
    this.destroyStatusFx();

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.enable = false;

    const payload: EnemyKilledPayload = { x: this.x, y: this.y, enemy: this };
    this.scene.events.emit("enemy-killed", payload);

    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scale: 0.5,
      duration: 200,
      onComplete: () => {
        if (this.active) {
          this.destroy();
        }
      },
    });
  }

  /**
   * Default loot drop for any enemy type. Override per-subclass if a
   * variant needs different rewards.
   */
  public dropLoot(): LootDrop {
    return {
      coins: Phaser.Math.Between(1, 3),
      healChance: 0.15,
    };
  }

  public abstract update(
    time: number,
    delta: number,
    playerX: number,
    playerY: number,
  ): void;
}
