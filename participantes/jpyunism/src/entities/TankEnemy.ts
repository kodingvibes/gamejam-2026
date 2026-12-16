import Phaser from "phaser";
import { ENEMY, KNOCKBACK } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Enemy } from "./Enemy";

/**
 * Slow, beefy enemy with high HP and damage. Bigger hitbox to match its
 * larger sprite. Shows an HP bar only after it has taken its first hit.
 */
export class TankEnemy extends Enemy {
  private hpBar: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(
      scene,
      x,
      y,
      texKey("enemy-tank"),
      ENEMY.TANK.hp,
      ENEMY.TANK.speed,
      ENEMY.TANK.damage,
      col(theme().tank),
    );

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(32, 32);
    this.knockbackResistance = KNOCKBACK.TANK_RESISTANCE;
  }

  public update(
    time: number,
    _delta: number,
    playerX: number,
    playerY: number,
  ): void {
    if (!this.isAlive) {
      return;
    }

    this.scene.physics.moveTo(this, playerX, playerY, this.getMoveSpeed(time));

    const dx = playerX - this.x;
    const dy = playerY - this.y;
    this.rotation = Math.atan2(dy, dx);
    this.hpBar?.setPosition(this.x, this.y - ENEMY.TANK_HP_BAR_Y_OFFSET);
  }

  protected onDamaged(): void {
    this.drawHpBar();
  }

  private drawHpBar(): void {
    if (!this.hpBar) {
      this.hpBar = this.scene.add.graphics();
      this.hpBar.setDepth(this.depth + 2);
    }

    const width = ENEMY.TANK_HP_BAR_W;
    const height = ENEMY.TANK_HP_BAR_H;
    const pct = Math.max(0, Math.min(1, this.hp / this.maxHp));
    const left = -width / 2;

    this.hpBar.clear();
    const t = theme();
    this.hpBar.fillStyle(col(t.xpBg), 0.85);
    this.hpBar.fillRect(left, 0, width, height);
    this.hpBar.fillStyle(col(t.tank), 1);
    this.hpBar.fillRect(left, 0, width * pct, height);
    this.hpBar.lineStyle(1, col(t.text), 0.45);
    this.hpBar.strokeRect(left, 0, width, height);
    this.hpBar.setPosition(this.x, this.y - ENEMY.TANK_HP_BAR_Y_OFFSET);
    this.hpBar.setVisible(true);
  }

  protected die(): void {
    this.hpBar?.setVisible(false);
    super.die();
  }

  protected cleanupVisuals(): void {
    if (this.hpBar?.active) {
      this.hpBar.destroy();
    }
    this.hpBar = null;
  }
}
