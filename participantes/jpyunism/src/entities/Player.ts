import Phaser from "phaser";
import { DRIFT, LEVEL_UP, PICKUP, PLAYER } from "../core/Constants";
import { Weapon, type WeaponId } from "../weapons/Weapon";
import { fireShotPattern } from "../weapons/ShotPattern";
import { playCombatCue, playWeaponSfx } from "../audio/WeaponSfx";
import { resolveAim, resolveMovement, type Vec2 } from "../core/InputVector";
import { DriftDash } from "../systems/DriftDash";
import { HotSwap } from "../systems/HotSwap";
import { computePowerUpStats, type PowerUpBaseStats } from "../systems/PowerUpStacking";
import {
  computeRunBuildStats,
  type RunBuildComputedStats,
} from "../systems/RunBuildCatalog";
import type { PowerUpOption } from "../systems/LevelUpManager";
import { texKey } from "../core/Theme";

export interface PlayerDamageOutcome {
  absorbedByAegis: boolean;
  shieldAbsorbed: number;
  hpLost: number;
}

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
  public aegisChargeActive: boolean = false;
  public readonly driftDash: DriftDash = new DriftDash();
  public readonly hotSwap: HotSwap = new HotSwap();
  public buildStats: RunBuildComputedStats | null = null;
  public evolutionsSet: Set<string> = new Set();

  /** Immutable post-meta stats used to rebuild power-up modifiers. */
  private powerUpBaseStats: PowerUpBaseStats | null = null;
  private nextDriftTrailAtMs: number = 0;
  private readonly pointerWorldPoint: Phaser.Math.Vector2 =
    new Phaser.Math.Vector2();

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

    if (
      this.driftDash.tryConsumeBuffered(time, movement, this.lastAimDirection)
    ) {
      this.onDriftActivated(time);
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    const dashVel = this.driftDash.getDashVelocity(time);
    if (dashVel) {
      body.setVelocity(dashVel.x, dashVel.y);
      if (time >= this.nextDriftTrailAtMs) {
        this.nextDriftTrailAtMs = time + DRIFT.AFTERIMAGE_INTERVAL_MS;
        this.emit(
          "player-drift-trail",
          this.x,
          this.y,
          Math.atan2(dashVel.y, dashVel.x),
        );
      }
    } else {
      body.setVelocity(movement.x * this.speed, movement.y * this.speed);
    }

    // Project the pointer through the live camera transform so aim stays on
    // the on-screen cursor even while the camera follows or looks ahead.
    const pointerWorld = this.scene.cameras.main.getWorldPoint(
      pointer.x,
      pointer.y,
      this.pointerWorldPoint,
    );
    const pointerDirection: Vec2 = {
      x: pointerWorld.x - this.x,
      y: pointerWorld.y - this.y,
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

  public tryDriftDash(time: number): boolean {
    if (!this.isAlive) {
      return false;
    }
    // Defer activation to the next update frame so the dash direction uses
    // that frame's fresh movement input instead of the previous frame's.
    return this.driftDash.queueRequest(time);
  }

  private onDriftActivated(time: number): void {
    this.invulnerableUntil = Math.max(
      this.invulnerableUntil,
      time + DRIFT.IFRAMES_MS,
    );
    this.nextDriftTrailAtMs = time;
    playCombatCue(this.scene, "drift");
    this.emit("player-drifted", this.driftDash.direction);
  }

  public takeDamage(amount: number, time: number): PlayerDamageOutcome {
    if (!this.isAlive) {
      return { absorbedByAegis: false, shieldAbsorbed: 0, hpLost: 0 };
    }
    if (time < this.invulnerableUntil || this.driftDash.isInvulnerable(time)) {
      return { absorbedByAegis: false, shieldAbsorbed: 0, hpLost: 0 };
    }
    if (this.aegisChargeActive || this.tempShieldActive === true) {
      this.aegisChargeActive = false;
      this.tempShieldActive = false;
      this.lastDamageTime = time;
      this.invulnerableUntil = time + PLAYER.INVULNERABILITY_MS;
      const outcome: PlayerDamageOutcome = {
        absorbedByAegis: true,
        shieldAbsorbed: 0,
        hpLost: 0,
      };
      this.emit("player-aegis-blocked");
      this.emit("player-damaged", outcome);
      return outcome;
    }

    let remaining = amount;
    let shieldAbsorbed = 0;
    let hpLost = 0;
    if (this.shield > 0) {
      shieldAbsorbed = Math.min(this.shield, remaining);
      this.shield -= shieldAbsorbed;
      remaining -= shieldAbsorbed;
    }
    if (remaining > 0) {
      hpLost = Math.min(this.hp, remaining);
      this.hp -= remaining;
    }

    this.lastDamageTime = time;
    this.invulnerableUntil = time + PLAYER.INVULNERABILITY_MS;
    const outcome: PlayerDamageOutcome = {
      absorbedByAegis: false,
      shieldAbsorbed,
      hpLost,
    };
    this.emit("player-damaged", outcome);

    if (this.hp <= 0) {
      this.hp = 0;
      this.isAlive = false;
      this.emit("player-died");
    }
    return outcome;
  }

  public equip(weapons: Weapon[]): void {
    this.weapons = weapons;
    this.activeWeaponIndex = 0;
    this.powerUpBaseStats = null;
    this.buildStats = null;
    this.evolutionsSet.clear();
    this.aegisChargeActive = false;
    this.hotSwap.reset();
    this.driftDash.cooldownMultiplier = 1;
  }

  public getEquippedWeaponIds(): WeaponId[] {
    return this.weapons.map((weapon) => weapon.id);
  }

  public getGlobalDamageMultiplier(): number {
    const primary = this.weapons[0];
    if (!primary || primary.defaultDamage <= 0) {
      return 1;
    }
    return primary.damage / primary.defaultDamage;
  }

  public getMagnetRadiusPx(): number {
    return this.buildStats?.magnetRadiusPx ?? PICKUP.BASE_MAGNET_RADIUS_PX;
  }

  public getCreditValueMultiplier(): number {
    return this.buildStats?.creditValueMultiplier ?? 1;
  }

  public getElementalDurationMultiplier(): number {
    return this.buildStats?.elementalCatalyst
      ? 1 + LEVEL_UP.CATALYST_DURATION_BONUS
      : 1;
  }

  public hasEvolution(id: string): boolean {
    return this.evolutionsSet.has(id);
  }

  /**
   * Captures the stats after meta upgrades and before any run power-up. The
   * recompute path uses these as its only source of truth for restoration.
   */
  public capturePowerUpBases(): void {
    this.powerUpBaseStats = {
      speed: this.speed,
      maxShield: this.maxShield,
      shieldRechargeRate: this.shieldRechargeRate,
      weapons: this.weapons.map((weapon) => ({
        damage: weapon.damage,
        cooldown: weapon.cooldown,
      })),
    };
  }

  /** Rebuilds permanent run-build modifiers + active Overdrives from base stats. */
  public recomputeBuildModifiers(
    ownedStacks: ReadonlyMap<string, number> | Record<string, number>,
    activeOverdriveIds: ReadonlyArray<string>,
  ): void {
    if (!this.powerUpBaseStats) {
      this.capturePowerUpBases();
    }
    if (!this.powerUpBaseStats) {
      return;
    }

    const stats = computeRunBuildStats(
      this.powerUpBaseStats,
      ownedStacks,
      activeOverdriveIds,
    );
    this.buildStats = stats;
    this.evolutionsSet = new Set(stats.evolutions);
    this.speed = stats.speed;
    this.maxShield = stats.maxShield;
    this.shield = Math.min(this.shield, this.maxShield);
    this.shieldRechargeRate = stats.shieldRechargeRate;
    this.driftDash.cooldownMultiplier = stats.driftCooldownMultiplier;

    for (let i = 0; i < this.weapons.length; i++) {
      const computedWeapon = stats.weapons[i];
      const weapon = this.weapons[i];
      if (!computedWeapon || !weapon) {
        continue;
      }
      weapon.damage = computedWeapon.damage;
      weapon.cooldown = computedWeapon.cooldown;
    }
  }

  /** Legacy helper preserved for compatibility. */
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
    if (this.weapons.length < 2) {
      return;
    }
    this.selectWeapon(this.activeWeaponIndex === 0 ? 1 : 0);
  }

  public selectWeapon(index: number): void {
    if (
      index < 0 ||
      index >= this.weapons.length ||
      index === this.activeWeaponIndex
    ) {
      return;
    }
    this.activeWeaponIndex = index;
    const now = this.scene?.time?.now ?? 0;
    if (this.hotSwap.onWeaponSwitched(now)) {
      const shieldRestore = this.buildStats?.hotSwapShieldRestore ?? 0;
      if (shieldRestore > 0) {
        this.shield = Math.min(this.maxShield, this.shield + shieldRestore);
      }
      playCombatCue(this.scene, "hotSwap");
      this.emit("player-hot-swap");
    }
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
    const modifiers = this.hotSwap.consumeForShot(
      time,
      weapon.id === "ElectricBeam",
    );
    const tripleShotActive = this.scene.data.get("triple-shot-active") === true;
    const splitPrism = this.buildStats?.splitPrism === true;
    const elementalDurationMultiplier = this.getElementalDurationMultiplier();
    const globalDamageMultiplier = this.getGlobalDamageMultiplier();
    fireShotPattern(
      (angle, damageScale, isExtraCopy) =>
        weapon.fire(this.scene, this.x, this.y, angle, {
          damageMultiplier: modifiers.damageMultiplier * damageScale,
          knockbackMultiplier: modifiers.knockbackMultiplier,
          isExtraCopy,
          evolutions: this.evolutionsSet,
          elementalDurationMultiplier,
          globalDamageMultiplier,
        }),
      this.aimAngle,
      tripleShotActive,
      splitPrism,
    );
    weapon.lastFiredAt = time;
    this.shotsFired += 1;
    playWeaponSfx(this.scene, weapon.id);
    this.emit("weapon-fired", this.aimAngle);
  }

  public get hpPercent(): number {
    return this.hp / this.maxHp;
  }

  public get shieldPercent(): number {
    return this.shield / this.maxShield;
  }
}