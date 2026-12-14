import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  paused: boolean;
  player: null | { shotsFired: number };
  activeCombatFx: number;
  combatFxSpawned: number;
  cameraShakeActive: boolean;
  screenShake: boolean;
};

type TestApi = {
  getSnapshot(): Snapshot;
  prepareCombatReadability(): void;
  spawnEnemyType(kind: "chaser" | "shooter" | "tank"): void;
  forcePlayerDamage(): void;
  forceGameOver(): void;
};

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function startRun(page: Page, width: number, height: number): Promise<void> {
  await page.goto("/");
  await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(1000);
  const s = Math.max(0.45, width / 1280);
  const cardW = 180 * s;
  const gap = 18 * s;
  const total = 5 * cardW + 4 * gap;
  const startX = width / 2 - total / 2 + cardW / 2;
  const rowY = height * 0.55;
  // Electric Beam (fourth card) + Plasma Gun (first card).
  await page.mouse.click(startX + 3 * (cardW + gap), rowY);
  await page.mouse.click(startX, rowY);
  await page.waitForTimeout(150);
  await page.mouse.click(width / 2, height * 0.85);
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
    .toBe("GameScene");
}

test("sustained fire stays under the particle cap and restart clears effects", async ({ page }) => {
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await startRun(page, 1280, 720);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    for (let i = 0; i < 4; i++) api.spawnEnemyType("tank");
  });

  await page.mouse.move(640, 140);
  await page.mouse.down();
  await page.waitForTimeout(2600);
  const during = await snapshot(page);
  await page.screenshot({
    path: "/private/var/folders/kd/n19_sdm53fj6b37wk4pg0c380000gn/T/opencode/neon-effects.png",
  });
  await page.mouse.up();

  expect(during.activeCombatFx).toBeLessThanOrEqual(80);
  expect(during.combatFxSpawned).toBeGreaterThan(80);
  expect(during.player!.shotsFired).toBeGreaterThan(20);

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
  await page.waitForTimeout(200);

  expect((await snapshot(page)).activeCombatFx).toBe(0);
  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("reduced motion defaults screen shake off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startRun(page, 1280, 720);
  const result = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.forcePlayerDamage();
    return api.getSnapshot();
  });
  expect(result.screenShake).toBe(false);
  expect(result.cameraShakeActive).toBe(false);
});

test("saved screen shake preference false overrides the default", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("neon-drift:settings", JSON.stringify({ screenShake: false }));
  });
  await startRun(page, 1280, 720);
  const result = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.forcePlayerDamage();
    return api.getSnapshot();
  });
  expect(result.screenShake).toBe(false);
  expect(result.cameraShakeActive).toBe(false);
});

test("screen shake defaults on and reacts to player damage", async ({ page }) => {
  await startRun(page, 1280, 720);
  const result = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.forcePlayerDamage();
    return api.getSnapshot();
  });
  expect(result.screenShake).toBe(true);
  expect(result.cameraShakeActive).toBe(true);
});
