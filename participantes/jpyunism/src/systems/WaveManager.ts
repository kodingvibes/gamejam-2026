import Phaser from "phaser";
import { ENEMY, WAVE } from "../core/Constants";
import { ChaserEnemy } from "../entities/ChaserEnemy";
import { ShooterEnemy } from "../entities/ShooterEnemy";
import { TankEnemy } from "../entities/TankEnemy";
import { SpawnTelegraph } from "./SpawnTelegraph";
import {
  getEnemyHealthMultiplier,
  getSpawnIntervalForWave,
} from "./WaveSchedule";

const ENEMY_COLORS = {
  chaser: ENEMY.CHASER.tint,
  shooter: ENEMY.SHOOTER.tint,
  tank: ENEMY.TANK.tint,
} as const;

type SpawnKind = keyof typeof ENEMY_COLORS;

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
  public currentSpawnIntervalMs: number = 0;

  public spawnTimer: Phaser.Time.TimerEvent | null = null;
  public hordeTimer: Phaser.Time.TimerEvent | null = null;
  public hordeActiveTimer: Phaser.Time.TimerEvent | null = null;

  private readonly spawnMargin: number = WAVE.SPAWN_MARGIN;
  private readonly hordeDurationMs: number = WAVE.HORDE_DURATION_MS;
  private readonly hordeIntervalMs: number = WAVE.HORDE_INTERVAL_MS;
  private readonly spawnTelegraph: SpawnTelegraph;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: Phaser.Physics.Arcade.Group,
  ) {
    this.spawnTelegraph = new SpawnTelegraph(scene);
  }

  public get currentWave(): number {
    return this.waveNumber;
  }

  public get pendingSpawnCount(): number {
    return this.spawnTelegraph.pendingCount;
  }

  public get isHordeWarningActive(): boolean {
    const remaining = this.nextHordeInMs;
    return (
      !this.isHordeActive &&
      remaining > 0 &&
      remaining <= WAVE.HORDE_WARNING_MS
    );
  }

  public start(): void {
    this.scheduleNextSpawn();

    this.hordeTimer = this.scene.time.addEvent({
      delay: this.hordeIntervalMs,
      callback: () => this.triggerHorde(),
      callbackScope: this,
      loop: true,
    });
  }

  public stop(): void {
    this.spawnTimer?.remove(false);
    this.spawnTimer = null;
    this.hordeTimer?.remove(false);
    this.hordeTimer = null;
    this.hordeActiveTimer?.remove(false);
    this.hordeActiveTimer = null;
    this.spawnTelegraph.cancelAll();
  }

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

  /** Telegraphs one random enemy at a random edge of the visible camera. */
  public spawnEnemy(): void {
    const kind: SpawnKind =
      Phaser.Math.Between(1, 100) <= WAVE.CHASER_WEIGHT
        ? "chaser"
        : "shooter";
    this.telegraphSpawn(kind);
  }

  /** Dev-only: replaces the next natural horde with a short, deterministic one. */
  public scheduleHordeForTest(delayMs: number = 1_800): void {
    this.hordeTimer?.remove(false);
    this.hordeTimer = this.scene.time.delayedCall(delayMs, () => {
      this.hordeTimer = null;
      this.triggerHorde();
    });
  }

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
      this.telegraphSpawn("tank");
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

  public onEnemyKilled(x: number, y: number): { x: number; y: number } {
    this.enemiesKilledThisWave += 1;
    return { x, y };
  }

  public getSpawnInterval(): number {
    return getSpawnIntervalForWave(this.currentWave);
  }

  public get nextHordeInMs(): number {
    return this.hordeTimer?.getRemaining() ?? 0;
  }

  private telegraphSpawn(kind: SpawnKind): void {
    const pos = this.pickSpawnPosition();

    this.spawnTelegraph.show(pos.x, pos.y, ENEMY_COLORS[kind], () => {
      const enemy =
        kind === "chaser"
          ? new ChaserEnemy(this.scene, pos.x, pos.y)
          : kind === "shooter"
            ? new ShooterEnemy(this.scene, pos.x, pos.y)
            : new TankEnemy(this.scene, pos.x, pos.y);
      this.enemies.add(enemy);
      enemy.applyDifficulty(getEnemyHealthMultiplier(this.currentWave));
    });
  }

  public update(_time: number, _delta: number): void {
    // Reserved for future per-frame logic.
  }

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
