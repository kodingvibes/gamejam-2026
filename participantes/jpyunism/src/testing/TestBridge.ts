import type Phaser from "phaser";
import type { GameScene } from "../scenes/GameScene";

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
  powerUps: Array<{ id: string; remainingMs: number | null }>;
  activeCombatFx: number;
  combatFxSpawned: number;
  cameraShakeActive: boolean;
  screenShake: boolean;
  paused: boolean;
  enemyCount: number;
  enemyProjectiles: number;
  chargingShooters: number;
  pendingSpawns: number;
  projectiles: number;
};

export interface NeonDriftTestApi {
  getSnapshot(): TestSceneSnapshot;
  forceGameOver(): void;
  forceLevelUp(): void;
  prepareCombatReadability(): void;
  spawnShooter(): void;
  spawnEnemyType(kind: "chaser" | "shooter" | "tank"): void;
  killAllEnemies(): void;
  forcePlayerDamage(): void;
  scheduleHordeWarning(): void;
  grantPowerUp(id: string): void;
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
          activeCombatFx: 0,
          combatFxSpawned: 0,
          cameraShakeActive: false,
          screenShake: false,
          paused: false,
          enemyCount: 0,
          enemyProjectiles: 0,
          chargingShooters: 0,
          pendingSpawns: 0,
          projectiles: 0,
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
    getSceneDataFlag(key: string): boolean {
      return activeGameScene(game)?.getSceneDataFlagForTest(key) ?? false;
    },
    fireOnce(): void {
      activeGameScene(game)?.fireOnceForTest();
    },
  };
}
