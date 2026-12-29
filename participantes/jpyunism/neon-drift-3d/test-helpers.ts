import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RunSnapshot } from "./src/core/RunState";

declare global {
  interface Window {
    __NEON_DRIFT__?: RunSnapshot;
    __NEON_DRIFT_READY__?: boolean;
    __NEON_DRIFT_DEBUG__?: {
      screen(): "menu" | "run" | "gameover";
      start(loadout?: [string, string]): void;
      spawnEnemy(kind: string, distance?: number): void;
      enemyKinds(): string[];
      renderNow(): void;
      enemyRimPoint(kind?: string): { x: number; y: number } | null;
      enableTouch(): void;
      aimDirection(): { x: number; z: number };
      spawnEnemyAt(kind: string, x: number, z: number, elite?: string | null): number;
      spawnTelegraphed(kind: string): void;
      forceHorde(): string;
      pendingSpawns(): number;
      queued(): number;
      grantCoins(amount: number): void;
      hurtPlayer(amount: number): void;
      forceLevelUp(): void;
      setWave(wave: number): void;
      swapWeapon(): void;
      autoFire(on?: boolean): boolean;
      aimLocked(): boolean;
      reticle(): { visible: boolean; locked: boolean; onTop: boolean; x: number; z: number };
      dashState(): { ready: boolean; active: boolean; remaining: number };
      nearMisses(): number;
      pillars(): { x: number; z: number; halfX: number; halfZ: number }[];
      hasLineOfSight(ax: number, az: number, bx: number, bz: number, radius?: number): boolean;
      fireAt(x: number, z: number): void;
      enemies(): {
        kind: string;
        hp: number;
        maxHp: number;
        damage: number;
        x: number;
        z: number;
        elite: string | null;
        burning: boolean;
        shocked: boolean;
      }[];
      applyStatus(kind: string, x: number, z: number): boolean;
      hurtEnemy(id: number, amount: number): boolean;
      lootCount(): number;
      setLevel(level: number): void;
      offer(): { id: string; name: string }[];
      weapons(): { id: string; damage: number; cooldown: number; evolution: string | null }[];
      pickPowerUp(id: string): void;
      spawnLoot(kind: string, x: number, z: number): void;
      enemyProjectile(fromX: number, fromZ: number, dirX: number, dirZ: number, damage: number): void;
      clearEnemies(): void;
      enemyShots(): number;
      pickPowerUp(id: string): void;
      bulletPositions(): { x: number; z: number }[];
      loadout(): [string, string];
      hitStops(): number;
      shake(): number;
      waveSpeedScale(): number;
      enemyPush(id: number): number;
      setScreenShake(on: boolean): void;
      damageNumbers(): number;
      enemyBars(): number;
      ranks(): { id: string; rank: number; max: number }[];
      overdriveKind(): string | null;
      phaseNodes(): number;
      lastShot(): { pierce: number; bounce: number; knockback: number } | null;
      spawnLoot(kind: string, x: number, z: number, variant?: string): void;
      menuShots(): number;
      cones(): number;
      menuCones(): number;
      musicTracks(): number;
      musicTracksDetail(): string;
      audioLocked(): boolean;
      forceAudioLock(locked: boolean): void;
    };
  }
}

export const readState = async (page: Page): Promise<RunSnapshot> => {
  const snapshot = await page.evaluate(() => window.__NEON_DRIFT__ ?? null);
  if (!snapshot) throw new Error("el juego no publico estado");
  return snapshot;
};

export const bootGame = async (page: Page): Promise<void> => {
  await page.goto("/");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });
};

/** Arranca una Run sin pasar por el Menu: el Menu tiene su propio caso. */
export const startRun = async (page: Page): Promise<void> => {
  await bootGame(page);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start());
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  await expect(page.locator("#hud")).toBeVisible();
};
