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

/*
 * Geometria de la interfaz: lo que el gate mide y lo que rompio el reporte de iPhone
 * (ADR 0024). Un HUD grande o un boton tapado no rompen ningun test de conducta, asi
 * que se miden area, solapes, tamano de blanco y que elemento toma el centro.
 */
export interface HudReport {
  hudPercent: number;
  overlaps: { hud: string; control: string; px: number }[];
  smallTargets: string[];
  center: string;
  variant: string | null;
}

export const hudReport = async (page: Page): Promise<HudReport> =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const box = (sel: string): { x: number; y: number; w: number; h: number } | null => {
      const node = document.querySelector(sel);
      if (node === null) return null;
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    };
    const hudSelectors = [
      "#hud .hud-panel--status",
      "#hud .hud-row--counters",
      "#hud .hud-panel--level",
      "#hud .hud-panel--mobility",
      "#hud-slots",
      "#hud-buffs",
      "#hud-horde",
      "#hud-combo",
    ];
    // Sin dedo no hay capa tactil: la lista queda vacia y el caso mide el HUD solo.
    const controlSelectors = [
      "#touch-stick-move",
      "#touch-stick-aim",
      "#touch-fire",
      "#touch-swap",
      "#touch-dash",
      "#touch-pause",
    ];
    let hudArea = 0;
    const hudBoxes: { sel: string; box: { x: number; y: number; w: number; h: number } }[] = [];
    for (const sel of hudSelectors) {
      const found = box(sel);
      if (found === null) continue;
      hudArea += found.w * found.h;
      hudBoxes.push({ sel, box: found });
    }
    const overlaps: { hud: string; control: string; px: number }[] = [];
    const smallTargets: string[] = [];
    for (const sel of controlSelectors) {
      const control = box(sel);
      if (control === null) continue;
      if (Math.min(control.w, control.h) < 44) smallTargets.push(sel);
      for (const hud of hudBoxes) {
        const x = Math.max(0, Math.min(hud.box.x + hud.box.w, control.x + control.w) - Math.max(hud.box.x, control.x));
        const y = Math.max(0, Math.min(hud.box.y + hud.box.h, control.y + control.h) - Math.max(hud.box.y, control.y));
        const px = x * y;
        if (px > 0) overlaps.push({ hud: hud.sel, control: sel, px });
      }
    }
    const centerNode = document.elementFromPoint(vw / 2, vh / 2);
    return {
      hudPercent: (hudArea / (vw * vh)) * 100,
      overlaps,
      smallTargets,
      center: centerNode === null ? "" : centerNode.tagName,
      variant: document.querySelector("#hud")?.getAttribute("data-variant") ?? null,
    };
  });

