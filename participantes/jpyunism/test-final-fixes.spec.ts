import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  paused: boolean;
  player: null | { shield: number; maxShield: number; shotsFired: number };
  projectiles: number;
  powerUps: Array<{ id: string }>;
};

type TestApi = {
  getSnapshot(): Snapshot;
  prepareCombatReadability(): void;
  grantPowerUp(id: string): void;
  getSceneDataFlag(key: string): boolean;
  fireOnce(): void;
  forceGameOver(): void;
};

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function startRun(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(1000);
  const width = 1280;
  const height = 720;
  const s = Math.max(0.45, width / 1280);
  const cardW = 180 * s;
  const gap = 18 * s;
  const total = 5 * cardW + 4 * gap;
  const startX = width / 2 - total / 2 + cardW / 2;
  const rowY = height * 0.55;
  await page.mouse.click(startX, rowY);
  await page.mouse.click(startX + 2 * (cardW + gap), rowY);
  await page.waitForTimeout(150);
  await page.mouse.click(width / 2, height * 0.85);
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
    .toBe("GameScene");
}

test.use({ viewport: { width: 1280, height: 720 } });

test("Shield Surge fills the boosted maximum shield", async ({ page }) => {
  await startRun(page);
  const result = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.grantPowerUp("shield-boost");
    return api.getSnapshot();
  });
  expect(result.player).not.toBeNull();
  expect(result.player!.maxShield).toBe(100);
  expect(result.player!.shield).toBe(100);
});

test("Triple Shot fires a real spread and its flag clears on restart", async ({ page }) => {
  await startRun(page);
  const before = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.grantPowerUp("triple-shot");
    api.grantPowerUp("explosion-on-kill");
    api.grantPowerUp("piercing-shots");
    return api.getSnapshot();
  });
  const flags = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    return [
      api.getSceneDataFlag("triple-shot-active"),
      api.getSceneDataFlag("explosion-on-kill-active"),
      api.getSceneDataFlag("piercing-shots-active"),
    ];
  });
  expect(flags).toEqual([true, true, true]);
  expect(before.powerUps.map((entry) => entry.id)).toEqual(
    expect.arrayContaining(["triple-shot", "explosion-on-kill", "piercing-shots"]),
  );

  const projectileDelta = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    const start = api.getSnapshot().projectiles;
    api.fireOnce();
    return api.getSnapshot().projectiles - start;
  });
  expect(projectileDelta).toBe(3);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.forceGameOver();
  });
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
    .toBe("GameOverScene");
  await page.keyboard.press("r");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
    .toBe("GameScene");
  await page.waitForTimeout(150);

  const restartedFlags = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    return [
      api.getSceneDataFlag("triple-shot-active"),
      api.getSceneDataFlag("explosion-on-kill-active"),
      api.getSceneDataFlag("piercing-shots-active"),
    ];
  });
  expect(restartedFlags).toEqual([false, false, false]);
  expect((await snapshot(page)).powerUps).toEqual([]);
});
