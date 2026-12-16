import Phaser from "phaser";
import { ENEMY, MAP, WAVE } from "../core/Constants";
import { ChaserEnemy } from "../entities/ChaserEnemy";
import { ShooterEnemy } from "../entities/ShooterEnemy";
import { TankEnemy } from "../entities/TankEnemy";
import { ELITE_KINDS, type EliteKind } from "../entities/EliteModifier";
import { isPointClearOfObstacles, type Aabb } from "./LineOfSight";
import { SpawnTelegraph } from "./SpawnTelegraph";
import {
  getEliteCountForWave,
  getEnemyHealthMultiplier,
  getEnemySpeedMultiplier,
  getHordeProfileForWave,
  getSpawnIntervalForWave,
  type HordeThemeId,
} from "./WaveSchedule";

const ENEMY_COLORS = {
  chaser: ENEMY.CHASER.tint,
  shooter: ENEMY.SHOOTER.tint,
  tank: ENEMY.TANK.tint,
} as const;

type SpawnKind = keyof typeof ENEMY_COLORS;

interface SpawnOptions {
  forcedEdge?: number;
  eliteKind?: EliteKind;
}

/**
 * Coordinates continuous wave pressure, thematic Hordes (Enjambre Coral,
 * Fuego Cruzado, Escolta Acorazada), and guaranteed Elite appearances from
 * Wave 3 onward while respecting group capacity and obstacle clearance.
 */
export class WaveManager {
  public waveNumber: number = 1;
  public enemiesKilledThisWave: number = 0;
  public isHordeActive: boolean = false;
  public difficultyMultiplier: number = 1.0;
  public currentSpawnIntervalMs: number = WAVE.SPAWN_INTERVAL_MAX_MS;
  public activeHordeId: HordeThemeId = getHordeProfileForWave(1).id;
  public activeHordeName: string = getHordeProfileForWave(1).displayName;
  public upcomingHordeName: string = getHordeProfileForWave(2).displayName;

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

  public getHordeBannerLabel(): string {
    return this.isHordeActive ? this.activeHordeName : this.upcomingHordeName;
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

  /** Telegraphs one random enemy if enemy pool capacity allows. */
  public spawnEnemy(): void {
    if (this.remainingEnemyCapacity() <= 0) {
      return;
    }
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

    const profile = getHordeProfileForWave(this.currentWave);
    this.activeHordeId = profile.id;
    this.activeHordeName = profile.displayName;
    this.upcomingHordeName = getHordeProfileForWave(
      this.currentWave + 1,
    ).displayName;

    const capacity = this.remainingEnemyCapacity();
    const plannedTotal = Math.min(
      capacity,
      profile.totalUnits + profile.tankCount,
    );
    const tanks = Math.min(profile.tankCount, plannedTotal);
    const mixed = Math.max(0, plannedTotal - tanks);
    const eliteQuota = Math.min(
      plannedTotal,
      getEliteCountForWave(this.currentWave),
    );

    let elitesAssigned = 0;
    const nextEliteKind = (): EliteKind | undefined => {
      if (elitesAssigned >= eliteQuota) {
        return undefined;
      }
      const pick = ELITE_KINDS[(this.currentWave + elitesAssigned) % ELITE_KINDS.length]!;
      elitesAssigned += 1;
      return pick;
    };

    const flankAxisBase = Phaser.Math.Between(0, 1) * 2; // 0/1 (top/bottom) or 2/3 (left/right)
    for (let i = 0; i < tanks; i++) {
      const candidateElite = nextEliteKind();
      const eliteKind: EliteKind | undefined =
        candidateElite === "burst" ? "armored" : candidateElite;
      this.telegraphSpawn("tank", {
        forcedEdge: profile.flankingEdges ? flankAxisBase + (i % 2) : undefined,
        eliteKind,
      });
    }

    for (let i = 0; i < mixed; i++) {
      const eliteKind = nextEliteKind();
      const rollShooter = Math.random() < profile.shooterRatio;
      const kind: SpawnKind =
        eliteKind === "burst" || rollShooter ? "shooter" : "chaser";
      this.telegraphSpawn(kind, {
        forcedEdge: profile.flankingEdges
          ? flankAxisBase + ((i + tanks) % 2)
          : undefined,
        eliteKind,
      });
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

  private remainingEnemyCapacity(): number {
    const max = this.enemies.maxSize > 0 ? this.enemies.maxSize : 80;
    const active = this.enemies.countActive(true);
    return Math.max(0, max - active - this.pendingSpawnCount);
  }

  private telegraphSpawn(kind: SpawnKind, options: SpawnOptions = {}): void {
    const pos = this.pickSpawnPosition(options.forcedEdge);
    const waveAtSchedule = this.currentWave;

    this.spawnTelegraph.show(pos.x, pos.y, ENEMY_COLORS[kind], () => {
      if (this.enemies.isFull()) {
        return;
      }
      const enemy =
        kind === "chaser"
          ? new ChaserEnemy(this.scene, pos.x, pos.y)
          : kind === "shooter"
            ? new ShooterEnemy(this.scene, pos.x, pos.y)
            : new TankEnemy(this.scene, pos.x, pos.y);
      this.enemies.add(enemy);
      enemy.applyDifficulty(
        getEnemyHealthMultiplier(waveAtSchedule),
        getEnemySpeedMultiplier(waveAtSchedule),
      );
      if (options.eliteKind) {
        enemy.promoteToElite(options.eliteKind);
      }
    });
  }

  public update(_time: number, _delta: number): void {
    // Reserved for future per-frame logic.
  }

  private pickSpawnPosition(forcedEdge?: number): { x: number; y: number } {
    const cam = this.scene.cameras.main;
    const camW = cam.width;
    const camH = cam.height;
    const camX = cam.scrollX;
    const camY = cam.scrollY;
    const arenaWidth = this.scene.physics.world.bounds.width;
    const arenaHeight = this.scene.physics.world.bounds.height;
    const pillarAabbs =
      (this.scene.data.get("pillarAabbs") as Aabb[] | undefined) ?? [];
    const safeInset = MAP.WALL_THICKNESS + WAVE.SPAWN_CLEARANCE_PX;

    let fallbackX = safeInset;
    let fallbackY = safeInset;

    for (let attempt = 0; attempt < WAVE.SPAWN_MAX_ATTEMPTS; attempt++) {
      const edge =
        attempt === 0 && forcedEdge !== undefined
          ? forcedEdge
          : Phaser.Math.Between(0, 3);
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

      spawnX = Phaser.Math.Clamp(spawnX, safeInset, arenaWidth - safeInset);
      spawnY = Phaser.Math.Clamp(spawnY, safeInset, arenaHeight - safeInset);
      fallbackX = spawnX;
      fallbackY = spawnY;

      if (
        isPointClearOfObstacles(
          spawnX,
          spawnY,
          WAVE.SPAWN_CLEARANCE_PX,
          arenaWidth,
          arenaHeight,
          MAP.WALL_THICKNESS,
          pillarAabbs,
        )
      ) {
        return { x: spawnX, y: spawnY };
      }
    }

    const step = 32;
    for (let x = safeInset; x <= arenaWidth - safeInset; x += step) {
      for (const y of [safeInset, arenaHeight - safeInset]) {
        if (
          isPointClearOfObstacles(
            x,
            y,
            WAVE.SPAWN_CLEARANCE_PX,
            arenaWidth,
            arenaHeight,
            MAP.WALL_THICKNESS,
            pillarAabbs,
          )
        ) {
          return { x, y };
        }
      }
    }
    for (let y = safeInset; y <= arenaHeight - safeInset; y += step) {
      for (const x of [safeInset, arenaWidth - safeInset]) {
        if (
          isPointClearOfObstacles(
            x,
            y,
            WAVE.SPAWN_CLEARANCE_PX,
            arenaWidth,
            arenaHeight,
            MAP.WALL_THICKNESS,
            pillarAabbs,
          )
        ) {
          return { x, y };
        }
      }
    }

    return { x: fallbackX, y: fallbackY };
  }
}
