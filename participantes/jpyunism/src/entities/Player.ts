import Phaser from "phaser";
import { Weapon } from "../weapons/Weapon";
import { fireShotPattern } from "../weapons/ShotPattern";
import { playWeaponSfx } from "../audio/WeaponSfx";
import { resolveAim, resolveMovement, type Vec2 } from "../core/InputVector";
import { computePowerUpStats, type PowerUpBaseStats } from "../systems/PowerUpStacking";
import type { PowerUpOption } from "../systems/LevelUpManager";
import { texKey } from "../core/Theme";

export interface MovementKeys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  public hp: number = 100;
  public maxHp: number = 100;
  public shield: number = 50;
  public maxShield: number = 50;
  public speed: number = 200;
  public aimAngle: number = 0;
  /** Last non-neutral aim direction, so releasing a stick cannot snap the gun. */
  public lastAimDirection: Vec2 = { x: 1, y: 0 };
  /** Successful weapon discharges, exposed to deterministic E2E tests. */
  public shotsFired: number = 0;
  public weapons: Weapon[] = [];
  public activeWeaponIndex: number = 0;
  public shieldRechargeDelay: number = 2500;
  public shieldRechargeRate: number = 12;
  public lastDamageTime: number = 0;
  public invulnerableUntil: number = 0;
  public isAlive: boolean = true;

  /** Immutable post-meta stats used to rebuild power-up modifiers. */
  private powerUpBaseStats: PowerUpBaseStats | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, texKey("player"));

    scene.add.existing(this);
    scene.physics.add.existing(this);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);
    body.setSize(24, 24);
    body.setOffset(0, 0);
  }

  public update(
    time: number,
    delta: number,
    cursors: MovementKeys,
    pointer: Phaser.Input.Pointer,
    aimVec?: Vec2 | null,
    analogMove?: Vec2,
    mobile: boolean = false,
  ): void {
    if (!this.isAlive) {
      return;
    }

    const keyboardMove: Vec2 = {
      x: Number(cursors.right) - Number(cursors.left),
      y: Number(cursors.down) - Number(cursors.up),
    };
    const movement = resolveMovement(keyboardMove, analogMove);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(movement.x * this.speed, movement.y * this.speed);

    const pointerDirection: Vec2 = {
      x: pointer.worldX - this.x,
      y: pointer.worldY - this.y,
    };
    const aimed = resolveAim(
      pointerDirection,
      aimVec ?? { x: 0, y: 0 },
      this.lastAimDirection,
      mobile,
    );
    this.lastAimDirection = aimed;
    this.aimAngle = Math.atan2(aimed.y, aimed.x);
    this.rotation = this.aimAngle;

    // Shield regeneration
    if (time - this.lastDamageTime > this.shieldRechargeDelay) {
      if (this.shield < this.maxShield) {
        this.shield = Math.min(
          this.maxShield,
          this.shield + this.shieldRechargeRate * (delta / 1000),
        );
      }
    }
  }

  public takeDamage(amount: number, time: number): void {
    if (!this.isAlive) {
      return;
    }
    if (time < this.invulnerableUntil) {
      return;
    }

    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      this.hp -= remaining;
    }

    this.lastDamageTime = time;
    this.invulnerableUntil = time + 500; // 500ms i-frames
    this.emit("player-damaged");

    if (this.hp <= 0) {
      this.hp = 0;
      this.isAlive = false;
      this.emit("player-died");
    }
  }

  public equip(weapons: Weapon[]): void {
    this.weapons = weapons;
    this.activeWeaponIndex = 0;
    this.powerUpBaseStats = null;
  }

  /**
   * Captures the stats after meta upgrades and before any run power-up. The
   * recompute path uses these as its only source of truth for restoration.
   */
  public capturePowerUpBases(): void {
    this.powerUpBaseStats = {
      speed: this.speed,
      maxShield: this.maxShield,
      weapons: this.weapons.map((weapon) => ({
        damage: weapon.damage,
        cooldown: weapon.cooldown,
      })),
    };
  }

  /** Rebuilds speed, shield, damage and cadence from base stats + active IDs. */
  public recomputePowerUpModifiers(
    activeDefinitions: readonly PowerUpOption[],
  ): void {
    if (!this.powerUpBaseStats) {
      this.capturePowerUpBases();
    }
    if (!this.powerUpBaseStats) {
      return;
    }

    const stats = computePowerUpStats(
      this.powerUpBaseStats,
      activeDefinitions,
    );
    this.speed = stats.speed;
    this.maxShield = stats.maxShield;
    this.shield = Math.min(this.shield, this.maxShield);

    for (let i = 0; i < this.weapons.length; i++) {
      const baseWeapon = stats.weapons[i];
      const weapon = this.weapons[i];
      if (!baseWeapon || !weapon) {
        continue;
      }
      weapon.damage = baseWeapon.damage;
      weapon.cooldown = baseWeapon.cooldown;
    }
  }

  public switchWeapon(): void {
    if (this.weapons.length === 0) {
      return;
    }
    this.activeWeaponIndex = this.activeWeaponIndex === 0 ? 1 : 0;
  }

  public get activeWeapon(): Weapon | undefined {
    return this.weapons[this.activeWeaponIndex];
  }

  public tryFire(time: number): void {
    const weapon = this.activeWeapon;
    if (!weapon) {
      return;
    }
    if (!weapon.canFire(time)) {
      return;
    }
    const tripleShotActive = this.scene.data.get("triple-shot-active") === true;
    fireShotPattern(
      (angle) => weapon.fire(this.scene, this.x, this.y, angle),
      this.aimAngle,
      tripleShotActive,
    );
    weapon.lastFiredAt = time;
    this.shotsFired += 1;
    playWeaponSfx(this.scene, weapon.name);
    this.emit("weapon-fired", this.aimAngle);
  }

  public get hpPercent(): number {
    return this.hp / this.maxHp;
  }

  public get shieldPercent(): number {
    return this.shield / this.maxShield;
  }
}