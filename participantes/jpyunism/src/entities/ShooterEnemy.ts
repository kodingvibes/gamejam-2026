import Phaser from "phaser";
import { ENEMY } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Enemy } from "./Enemy";
import { ShooterAttack } from "./ShooterAttack";

/**
 * Ranged enemy. Maintains a preferred distance from the player and telegraphs
 * each shot with a charge ring and aim line before firing.
 */
export class ShooterEnemy extends Enemy {
  public preferredDistance: number = ENEMY.SHOOTER_PREFERRED_DISTANCE;
  public fireInterval: number = ENEMY.SHOOTER_FIRE_INTERVAL_MS;
  public lastFiredAt: number = 0;

  private readonly attack = new ShooterAttack();
  private readonly chargeFx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(
      scene,
      x,
      y,
      texKey("enemy-shooter"),
      ENEMY.SHOOTER.hp,
      ENEMY.SHOOTER.speed,
      ENEMY.SHOOTER.damage,
      col(theme().shooter),
    );

    this.chargeFx = scene.add.graphics();
    this.chargeFx.setDepth(this.depth + 2);
  }

  public isCharging(): boolean {
    return this.isAlive && this.attack.progress > 0;
  }

  public update(
    time: number,
    delta: number,
    playerX: number,
    playerY: number,
  ): void {
    if (!this.isAlive) {
      return;
    }

    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const body = this.body as Phaser.Physics.Arcade.Body;

    if (distance < this.preferredDistance - 20) {
      this.scene.physics.moveTo(this, this.x - dx, this.y - dy, this.speed);
    } else if (distance > this.preferredDistance + 20) {
      this.scene.physics.moveTo(this, playerX, playerY, this.speed);
    } else {
      body.setVelocity(0, 0);
    }

    this.rotation = Math.atan2(dy, dx);

    const canAttack = time - this.lastFiredAt >= this.fireInterval;
    const state = this.attack.update(delta, canAttack);
    this.drawChargeTelegraph(dx, dy);

    if (state === "fire") {
      this.fire(playerX, playerY);
      this.lastFiredAt = time;
      this.attack.cancel();
      this.chargeFx.clear();
    }
  }

  private drawChargeTelegraph(dx: number, dy: number): void {
    const progress = this.attack.progress;
    this.chargeFx.clear();
    if (progress <= 0) {
      return;
    }

    const color = col(theme().shooter);
    const radius = ENEMY.SHOOTER_CHARGE_RING_RADIUS;
    const angle = Math.atan2(dy, dx);
    this.chargeFx.setPosition(this.x, this.y);
    this.chargeFx.lineStyle(2, color, 0.35 + progress * 0.6);
    this.chargeFx.strokeCircle(0, 0, radius);
    this.chargeFx.beginPath();
    this.chargeFx.arc(
      0,
      0,
      radius + 3,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * progress,
      false,
    );
    this.chargeFx.strokePath();
    this.chargeFx.lineStyle(ENEMY.SHOOTER_AIM_LINE_WIDTH, color, 0.18 + progress * 0.35);
    this.chargeFx.lineBetween(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      Math.cos(angle) * ENEMY.SHOOTER_AIM_LINE_LENGTH,
      Math.sin(angle) * ENEMY.SHOOTER_AIM_LINE_LENGTH,
    );
  }

  private fire(playerX: number, playerY: number): void {
    const angle = Phaser.Math.Angle.Between(this.x, this.y, playerX, playerY);
    const vx = Math.cos(angle) * ENEMY.SHOOTER_PROJECTILE_SPEED;
    const vy = Math.sin(angle) * ENEMY.SHOOTER_PROJECTILE_SPEED;

    const projectile = this.scene.add.circle(
      this.x,
      this.y,
      ENEMY.SHOOTER_PROJECTILE_RADIUS,
      col(theme().enemyProjectile),
    );

    const group = this.scene.data.get("enemyProjectiles") as Phaser.Physics.Arcade.Group | undefined;
    if (group && !group.isFull()) {
      group.add(projectile);
    } else {
      projectile.destroy();
      return;
    }

    const body = projectile.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(vx, vy);
    body.setCollideWorldBounds(true);
    body.onWorldBounds = true;

    projectile.once("worldbounds", () => {
      projectile.destroy();
    });
  }

  protected die(): void {
    this.attack.cancel();
    this.chargeFx.clear();
    super.die();
  }

  protected cleanupVisuals(): void {
    this.attack.cancel();
    if (this.chargeFx.active) {
      this.chargeFx.destroy();
    }
  }
}
