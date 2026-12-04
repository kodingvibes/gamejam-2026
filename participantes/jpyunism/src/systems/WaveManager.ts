import Phaser from "phaser";
import { Enemy } from "../entities/Enemy";
import { ChaserEnemy } from "../entities/ChaserEnemy";
import { ShooterEnemy } from "../entities/ShooterEnemy";
import { TankEnemy } from "../entities/TankEnemy";
import { WAVE } from "../core/Constants";
import {
  getEnemyHealthMultiplier,
  getSpawnIntervalForWave,
} from "./WaveSchedule";

/**
 * Coordinates enemy spawning: a continuous trickle plus periodic horde
 * waves. Wave 1 is the opening state; each horde advances the wave, tightens
 * the trickle cadence, and increases enemy health up to the design cap.
 */
export class WaveManager {
  public waveNumber: number = 1;
  public enemiesKilledThisWave: number = 0;
  public isHordeActive: boolean = false;
  public difficultyMultiplier: number = 1.0;
  /** Configured delay of the current trickle timer, read by the HUD/tests. */
  public currentSpawnIntervalMs: number = 0;

  public spawnTimer: Phaser.Time.TimerEvent | null = null;
  public hordeTimer: Phaser.Time.TimerEvent | null = null;
  public hordeActiveTimer: Phaser.Time.TimerEvent | null = null;

  private readonly spawnMargin: number = WAVE.SPAWN_MARGIN;
  private readonly hordeDurationMs: number = WAVE.HORDE_DURATION_MS;
  private readonly hordeIntervalMs: number = WAVE.HORDE_INTERVAL_MS;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
  ) {}

  public get currentWave(): number {
    return this.waveNumber;
  }

  public get isHordeWarningActive(): boolean {
    const remaining = this.nextHordeInMs;
    return (
      !this.isHordeActive &&
      remaining > 0 &&
      remaining <= WAVE.HORDE_WARNING_MS
    );
  }

  /** Starts the trickle schedule and the recurring horde timer. */
  public start(): void {
    this.scheduleNextSpawn();

    this.hordeTimer = this.scene.time.addEvent({
      delay: this.hordeIntervalMs,
      callback: () => this.triggerHorde(),
      callbackScope: this,
      loop: true,
    });
  }

  /** Tears down timers. Call from scene shutdown if you swap scenes. */
  public stop(): void {
    this.spawnTimer?.remove(false);
    this.spawnTimer = null;
    this.hordeTimer?.remove(false);
    this.hordeTimer = null;
    this.hordeActiveTimer?.remove(false);
    this.hordeActiveTimer = null;
  }

  /** Schedules exactly one trickle spawn using the current wave cadence. */
  private scheduleNextSpawn(): void {
    this.spawnTimer?.remove(false);
    this.currentSpawnIntervalMs = getSpawnIntervalForWave(this.currentWave);
    this.spawnTimer = this.scene.time.delayedCall(
      this.currentSpawnIntervalMs,
      () => {
        this.spawnTimer = null;
        this.spawnEnemy();
        this.scheduleNextSpawn();
      },
      undefined,
      this,
    );
  }

  /** Spawns one random enemy at a random edge of the visible camera. */
  public spawnEnemy(): Enemy {
    const enemy =
      Phaser.Math.Between(1, 100) <= WAVE.CHASER_WEIGHT
        ? new ChaserEnemy(this.scene, 0, 0)
        : new ShooterEnemy(this.scene, 0, 0);
    return this.addScaledEnemy(enemy);
  }

  /** Advances the wave, applies its health multiplier, and spawns a horde. */
  public triggerHorde(): void {
    this.waveNumber += 1;
    this.enemiesKilledThisWave = 0;
    this.difficultyMultiplier = getEnemyHealthMultiplier(this.currentWave);
    this.isHordeActive = true;

    const mixedCount = Phaser.Math.Between(
      WAVE.HORDE_MIXED_MIN,
      WAVE.HORDE_MIXED_MAX,
    );
    for (let i = 0; i < mixedCount; i++) {
      this.spawnEnemy();
    }

    for (let i = 0; i < WAVE.HORDE_TANK_COUNT; i++) {
      this.addScaledEnemy(new TankEnemy(this.scene, 0, 0));
    }

    this.scheduleNextSpawn();

    this.hordeActiveTimer?.remove(false);
    this.hordeActiveTimer = this.scene.time.addEvent({
      delay: this.hordeDurationMs,
      callback: () => {
        this.isHordeActive = false;
        this.hordeActiveTimer = null;
      },
      callbackScope: this,
    });
  }

  /**
   * Called when an enemy dies. Increments the counter for the active wave
   * and returns the enemy's last position so callers can drop loot there.
   */
  public onEnemyKilled(x: number, y: number): { x: number; y: number } {
    this.enemiesKilledThisWave += 1;
    return { x, y };
  }

  /** Returns the current deterministic trickle delay in ms. */
  public getSpawnInterval(): number {
    return getSpawnIntervalForWave(this.currentWave);
  }

  /** Time until the next horde trigger, in milliseconds. */
  public get nextHordeInMs(): number {
    return this.hordeTimer?.getRemaining() ?? 0;
  }

  /** Adds an enemy, positions it at a camera edge, and scales its HP. */
  private addScaledEnemy(enemy: Enemy): Enemy {
    this.enemies.add(enemy);
    const pos = this.pickSpawnPosition();
    enemy.setPosition(pos.x, pos.y);
    enemy.applyDifficulty(getEnemyHealthMultiplier(this.currentWave));
    return enemy;
  }

  public update(_time: number, _delta: number): void {
    // Reserved for future per-frame logic.
  }

  /**
   * Picks a point just outside the camera viewport on a random edge, then
   * clamps it to arena bounds so we never spawn inside a wall.
   */
  private pickSpawnPosition(): { x: number; y: number } {
    const cam = this.scene.cameras.main;
    const camW = cam.width;
    const camH = cam.height;
    const camX = cam.scrollX;
    const camY = cam.scrollY;
    const edge = Phaser.Math.Between(0, 3);
    let spawnX = 0;
    let spawnY = 0;

    switch (edge) {
      case 0:
        spawnX = Phaser.Math.Between(camX, camX + camW);
        spawnY = camY - this.spawnMargin;
        break;
      case 1:
        spawnX = Phaser.Math.Between(camX, camX + camW);
        spawnY = camY + camH + this.spawnMargin;
        break;
      case 2:
        spawnX = camX - this.spawnMargin;
        spawnY = Phaser.Math.Between(camY, camY + camH);
        break;
      case 3:
      default:
        spawnX = camX + camW + this.spawnMargin;
        spawnY = Phaser.Math.Between(camY, camY + camH);
        break;
    }

    const arenaWidth = this.scene.physics.world.bounds.width;
    const arenaHeight = this.scene.physics.world.bounds.height;
    spawnX = Phaser.Math.Clamp(spawnX, 0, arenaWidth);
    spawnY = Phaser.Math.Clamp(spawnY, 0, arenaHeight);
    return { x: spawnX, y: spawnY };
  }
}
