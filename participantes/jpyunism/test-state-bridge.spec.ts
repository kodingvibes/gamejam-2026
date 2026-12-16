import { test, expect } from "@playwright/test";

type Snapshot = {
  scene: string;
  player: null | { hp: number; weaponIds: string[]; x: number; y: number; aimAngle: number; weaponIndex: number; shotsFired: number; shield: number };
  wave: null | { current: number; nextHordeInMs: number; spawnIntervalMs: number };
  powerUps: Array<{ id: string; remainingMs: number | null }>;
  activeCombatFx: number;
  paused: boolean;
  hotSwap: null | {
    ready: boolean;
    buffActive: boolean;
    cooldownRemainingMs: number;
    totalActivations: number;
  };
  combustionCount: number;
  arcChainCount: number;
  eliteCount: number;
  overdrives: Array<{ id: string; remainingMs: number }>;
  combo: null | { kills: number; multiplier: number };
  arenaPickups: null | { total: number; credits: number; repairs: number; overdrives: number };
};

test("development test bridge exposes a live run snapshot", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(1200);

  // Select Plasma and Pulse, then start the run through the normal UI.
  await page.mouse.click(244, 396);
  await page.mouse.click(640, 396);
  await page.waitForTimeout(200);
  await page.mouse.click(640, 612);

  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const api = (window as unknown as { __NEON_DRIFT_TEST__?: { getSnapshot(): Snapshot } }).__NEON_DRIFT_TEST__;
        return api?.getSnapshot().scene ?? "missing";
      });
    }, { timeout: 5000 })
    .toBe("GameScene");

  const snapshot = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: { getSnapshot(): Snapshot } }).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
  expect(snapshot.player).not.toBeNull();
  expect(snapshot.player!.hp).toBeGreaterThan(0);
  expect(snapshot.player!.weaponIds).toHaveLength(2);
  expect(snapshot.wave).not.toBeNull();
  expect(snapshot.wave!.current).toBe(1);
  expect(snapshot.wave!.spawnIntervalMs).toBe(2800);
  expect(snapshot.paused).toBe(false);
  expect(snapshot.eliteCount).toBe(0);
  expect(snapshot.overdrives).toEqual([]);
  expect(snapshot.combo?.multiplier).toBe(1);
  expect(snapshot.arenaPickups).toEqual({
    total: 0,
    credits: 0,
    repairs: 0,
    overdrives: 0,
  });
  expect(snapshot.hotSwap).toEqual({
    ready: true,
    buffActive: false,
    cooldownRemainingMs: 0,
    totalActivations: 0,
  });
  expect(snapshot.combustionCount).toBe(0);
  expect(snapshot.arcChainCount).toBe(0);

  const beforePause = snapshot.wave!.nextHordeInMs;
  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: { forceLevelUp(): void } }).__NEON_DRIFT_TEST__;
    api.forceLevelUp();
  });
  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const api = (window as unknown as { __NEON_DRIFT_TEST__?: { getSnapshot(): Snapshot } }).__NEON_DRIFT_TEST__;
        return api?.getSnapshot().paused ?? false;
      });
    })
    .toBe(true);
  const duringPause = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: { getSnapshot(): Snapshot } }).__NEON_DRIFT_TEST__;
    return api.getSnapshot().wave!.nextHordeInMs;
  });
  await page.waitForTimeout(500);
  const afterWait = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: { getSnapshot(): Snapshot } }).__NEON_DRIFT_TEST__;
    return api.getSnapshot().wave!.nextHordeInMs;
  });
  expect(duringPause).toBeLessThanOrEqual(beforePause);
  expect(Math.abs(afterWait - duringPause)).toBeLessThan(50);
});
