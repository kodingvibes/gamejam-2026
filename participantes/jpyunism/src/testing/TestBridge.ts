import type Phaser from "phaser";
import type { GameScene } from "../scenes/GameScene";
import type { OverdriveId } from "../systems/RunBuildCatalog";
import type { EliteKind } from "../entities/EliteModifier";

export type TestPlayerSnapshot = {
  x: number;
  y: number;
  hp: number;
  shield: number;
  maxShield: number;
  aimAngle: number;
  weaponIndex: number;
  weaponIds: string[];
  shotsFired: number;
};

export type TestWaveSnapshot = {
  current: number;
  nextHordeInMs: number;
  spawnIntervalMs: number;
};

export type TestSceneSnapshot = {
  scene: string;
  player: TestPlayerSnapshot | null;
  wave: TestWaveSnapshot | null;
  powerUps: Array<{ id: string; stacks?: number; remainingMs: number | null }>;
  overdrives: Array<{ id: string; name: string; remainingMs: number }>;
  combo: { kills: number; multiplier: number; remainingMs: number; progress: number } | null;
  arenaPickups: { total: number; credits: number; repairs: number; overdrives: number } | null;
  activeCombatFx: number;
  combatFxSpawned: number;
  cameraShakeActive: boolean;
  screenShake: boolean;
  paused: boolean;
  enemyCount: number;
  eliteCount: number;
  enemyProjectiles: number;
  chargingShooters: number;
  pendingSpawns: number;
  projectiles: number;
  activeFireZones: number;
  totalKills: number;
  driftDash: {
    active: boolean;
    invulnerable: boolean;
    cooldownRemainingMs: number;
    totalActivations: number;
    nearMissCount: number;
  } | null;
  hotSwap: {
    ready: boolean;
    buffActive: boolean;
    cooldownRemainingMs: number;
    totalActivations: number;
  } | null;
  combustionCount: number;
  arcChainCount: number;
};

export interface NeonDriftTestApi {
  getSnapshot(): TestSceneSnapshot;
  forceGameOver(): void;
  forceLevelUp(): void;
  prepareCombatReadability(): void;
  spawnShooter(): void;
  spawnEnemyType(kind: "chaser" | "shooter" | "tank"): void;
  spawnEnemyAt(kind: "chaser" | "shooter" | "tank", x: number, y: number): void;
  spawnEliteAt(
    kind: "chaser" | "shooter" | "tank",
    eliteKind: EliteKind,
    x: number,
    y: number,
  ): void;
  spawnPillarAt(x: number, y: number, size?: number): void;
  equipWeapons(weaponIds: [string, string]): void;
  triggerDrift(): boolean;
  setPlayerShield(value: number): void;
  killAllEnemies(): void;
  forcePlayerDamage(): void;
  scheduleHordeWarning(): void;
  grantPowerUp(id: string): void;
  grantOverdrive(id: OverdriveId): void;
  spawnPickupAt(
    kind: "credit" | "repair" | "overdrive",
    x: number,
    y: number,
    valueOrId?: number | OverdriveId,
  ): void;
  setPlayerHp(hp: number): void;
  getSceneDataFlag(key: string): boolean;
  fireOnce(): void;
}

function activeGameScene(game: Phaser.Game): GameScene | null {
  if (
    !game.scene.isActive("GameScene") &&
    !game.scene.isPaused("GameScene")
  ) {
    return null;
  }
  return game.scene.getScene("GameScene") as GameScene;
}

/** Development-only inspection and deterministic state forcing for E2E tests. */
export function installTestBridge(game: Phaser.Game): void {
  if (typeof window === "undefined") {
    return;
  }

  window.__NEON_DRIFT_TEST__ = {
    getSnapshot(): TestSceneSnapshot {
      const scene = activeGameScene(game);
      if (!scene) {
        return {
          scene: game.scene.getScenes(true)[0]?.scene.key ?? "none",
          player: null,
          wave: null,
          powerUps: [],
          overdrives: [],
          combo: null,
          arenaPickups: null,
          activeCombatFx: 0,
          combatFxSpawned: 0,
          cameraShakeActive: false,
          screenShake: false,
          paused: false,
          enemyCount: 0,
          eliteCount: 0,
          enemyProjectiles: 0,
          chargingShooters: 0,
          pendingSpawns: 0,
          projectiles: 0,
          activeFireZones: 0,
          totalKills: 0,
          driftDash: null,
          hotSwap: null,
          combustionCount: 0,
          arcChainCount: 0,
        };
      }
      return { scene: "GameScene", ...scene.getTestSnapshot() };
    },
    forceGameOver(): void {
      activeGameScene(game)?.forceGameOverForTest();
    },
    forceLevelUp(): void {
      activeGameScene(game)?.forceLevelUpForTest();
    },
    prepareCombatReadability(): void {
      activeGameScene(game)?.prepareCombatReadabilityForTest();
    },
    spawnShooter(): void {
      activeGameScene(game)?.spawnShooterForTest();
    },
    spawnEnemyType(kind: "chaser" | "shooter" | "tank"): void {
      activeGameScene(game)?.spawnEnemyTypeForTest(kind);
    },
    spawnEnemyAt(kind: "chaser" | "shooter" | "tank", x: number, y: number): void {
      activeGameScene(game)?.spawnEnemyAtForTest(kind, x, y);
    },
    spawnEliteAt(
      kind: "chaser" | "shooter" | "tank",
      eliteKind: EliteKind,
      x: number,
      y: number,
    ): void {
      activeGameScene(game)?.spawnEliteAtForTest(kind, eliteKind, x, y);
    },
    spawnPillarAt(x: number, y: number, size?: number): void {
      activeGameScene(game)?.spawnPillarAtForTest(x, y, size);
    },
    equipWeapons(weaponIds: [string, string]): void {
      activeGameScene(game)?.equipWeaponsForTest(weaponIds);
    },
    triggerDrift(): boolean {
      return activeGameScene(game)?.triggerDriftForTest() ?? false;
    },
    setPlayerShield(value: number): void {
      activeGameScene(game)?.setPlayerShieldForTest(value);
    },
    killAllEnemies(): void {
      activeGameScene(game)?.killAllEnemiesForTest();
    },
    forcePlayerDamage(): void {
      activeGameScene(game)?.forcePlayerDamageForTest();
    },
    scheduleHordeWarning(): void {
      activeGameScene(game)?.scheduleHordeWarningForTest();
    },
    grantPowerUp(id: string): void {
      activeGameScene(game)?.grantPowerUpForTest(id);
    },
    grantOverdrive(id: OverdriveId): void {
      activeGameScene(game)?.grantOverdriveForTest(id);
    },
    spawnPickupAt(
      kind: "credit" | "repair" | "overdrive",
      x: number,
      y: number,
      valueOrId?: number | OverdriveId,
    ): void {
      activeGameScene(game)?.spawnPickupAtForTest(kind, x, y, valueOrId);
    },
    setPlayerHp(hp: number): void {
      activeGameScene(game)?.setPlayerHpForTest(hp);
    },
    getSceneDataFlag(key: string): boolean {
      return activeGameScene(game)?.getSceneDataFlagForTest(key) ?? false;
    },
    fireOnce(): void {
      activeGameScene(game)?.fireOnceForTest();
    },
  };
}
