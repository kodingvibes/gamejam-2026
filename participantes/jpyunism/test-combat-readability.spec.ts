import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  player: null | { hp: number; x: number; y: number };
  wave: null | { current: number };
  powerUps: Array<{ id: string; remainingMs: number | null }>;
  activeCombatFx: number;
  paused: boolean;
  enemyCount: number;
  enemyProjectiles: number;
  chargingShooters: number;
  pendingSpawns: number;
};

type CombatApi = {
  getSnapshot(): Snapshot;
  forceGameOver(): void;
  prepareCombatReadability(): void;
  spawnShooter(): void;
  killAllEnemies(): void;
};

function getSnapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const bridge = window as unknown as { __NEON_DRIFT_TEST__: CombatApi };
    return bridge.__NEON_DRIFT_TEST__.getSnapshot();
  });
}

function runCommand(
  page: Page,
  command: "prepareCombatReadability" | "spawnShooter" | "killAllEnemies" | "forceGameOver",
): Promise<void> {
  return page.evaluate((name) => {
    const bridge = window as unknown as { __NEON_DRIFT_TEST__: CombatApi };
    bridge.__NEON_DRIFT_TEST__[name]();
  }, command);
}

async function waitForScene(page: Page, scene: string): Promise<void> {
  await expect
    .poll(async () => (await getSnapshot(page)).scene, { timeout: 5000 })
    .toBe(scene);
}

async function waitForCharge(page: Page): Promise<void> {
  await expect
    .poll(async () => (await getSnapshot(page)).chargingShooters, { timeout: 5000 })
    .toBeGreaterThan(0);
}

async function startRun(page: Page): Promise<void> {
  const viewport = page.viewportSize()!;
  const s = Math.max(0.45, viewport.width / 1280);
  const cardW = 180 * s;
  const gap = 18 * s;
  const total = cardW * 5 + gap * 4;
  const firstCardX = viewport.width / 2 - total / 2 + cardW / 2;
  await page.goto("/");
  await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(1000);
  await page.mouse.click(firstCardX, viewport.height * 0.55);
  await page.mouse.click(firstCardX + (cardW + gap) * 2, viewport.height * 0.55);
  await page.mouse.click(viewport.width / 2, viewport.height * 0.85);
  await waitForScene(page, "GameScene");
}

test.describe("desktop combat", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

test("shooter windup is fair and a dying shooter cannot fire", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  await runCommand(page, "prepareCombatReadability");
  await runCommand(page, "spawnShooter");
  await waitForCharge(page);

  await page.screenshot({
    path: "/private/var/folders/kd/n19_sdm53fj6b37wk4pg0c380000gn/T/opencode/neon-combat-desktop.png",
  });

  const beforeKill = await getSnapshot(page);
  expect(beforeKill.enemyCount).toBe(1);
  expect(beforeKill.enemyProjectiles).toBe(0);

  await runCommand(page, "killAllEnemies");
  await page.waitForTimeout(700);

  const afterKill = await getSnapshot(page);
  expect(afterKill.enemyCount).toBe(0);
  expect(afterKill.enemyProjectiles).toBe(beforeKill.enemyProjectiles);
  expect(afterKill.chargingShooters).toBe(0);
  expect(pageErrors).toEqual([]);

  await runCommand(page, "forceGameOver");
  await waitForScene(page, "GameOverScene");
  await page.keyboard.press("r");
  await waitForScene(page, "GameScene");
  expect(pageErrors).toEqual([]);
});
});

test.describe("mobile combat", () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true });

  test("enemy silhouettes and windup remain readable on touch screens", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await startRun(page);
    await runCommand(page, "prepareCombatReadability");
    await runCommand(page, "spawnShooter");
    await waitForCharge(page);
    await page.screenshot({
      path: "/private/var/folders/kd/n19_sdm53fj6b37wk4pg0c380000gn/T/opencode/neon-combat-mobile.png",
    });
    expect(pageErrors).toEqual([]);
  });
});
