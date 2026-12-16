import Phaser from "phaser";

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
  private difficultyApplied: boolean = false;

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

  /** Scales max/current HP once at spawn so resume cannot apply it twice. */
  public applyDifficulty(multiplier: number): void {
    if (this.difficultyApplied || !Number.isFinite(multiplier)) {
      return;
    }
    this.difficultyApplied = true;
    this.maxHp = Math.round(this.maxHp * multiplier);
    this.hp = this.maxHp;
  }

  /**
   * Applies damage and triggers `die()` when HP drops to zero or below.
   */
  public takeDamage(amount: number): void {
    if (!this.isAlive) {
      return;
    }
    this.hp -= amount;
    this.onDamaged();
    this.scene.events.emit("enemy-damaged", { enemy: this });
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  /** Optional visual reaction hook for subclasses (e.g. a boss HP bar). */
  protected onDamaged(): void {}

  /** Releases subclass-owned combat visuals before the sprite is destroyed. */
  protected cleanupVisuals(): void {}

  public destroy(fromScene?: boolean): void {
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
