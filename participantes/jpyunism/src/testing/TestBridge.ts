import type Phaser from "phaser";
import type { GameScene } from "../scenes/GameScene";

export type TestPlayerSnapshot = {
  x: number;
  y: number;
  hp: number;
  shield: number;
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
  paused: boolean;
};

export interface NeonDriftTestApi {
  getSnapshot(): TestSceneSnapshot;
  forceGameOver(): void;
  forceLevelUp(): void;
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
          paused: false,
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
  };
}
