import Phaser from "phaser";
import { ENEMY } from "../core/Constants";
import { col, texKey, theme } from "../core/Theme";
import { Enemy } from "./Enemy";

/**
 * Fast, fragile enemy that rushes straight at the player.
 */
export class ChaserEnemy extends Enemy {
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(
      scene,
      x,
      y,
      texKey("enemy-chaser"),
      ENEMY.CHASER.hp,
      ENEMY.CHASER.speed,
      ENEMY.CHASER.damage,
      col(theme().chaser),
    );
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

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body.velocity.x !== 0 || body.velocity.y !== 0) {
      this.rotation = Math.atan2(body.velocity.y, body.velocity.x);
    }
  }
}
