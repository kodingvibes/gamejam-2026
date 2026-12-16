import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  paused: boolean;
  player: null | {
    x: number;
    y: number;
    hp: number;
    shield: number;
    maxShield: number;
    shotsFired: number;
    aimAngle: number;
    weaponIndex: number;
  };
  projectiles: number;
  powerUps: Array<{ id: string; stacks?: number; remainingMs: number | null }>;
  overdrives: Array<{ id: string; name: string; remainingMs: number }>;
  combo: null | { kills: number; multiplier: number; remainingMs: number };
  arenaPickups: null | { total: number; credits: number; repairs: number; overdrives: number };
  enemyCount: number;
  activeFireZones: number;
  totalKills: number;
};

type TestApi = {
  getSnapshot(): Snapshot;
  prepareCombatReadability(): void;
  grantPowerUp(id: string): void;
  grantOverdrive(id: string): void;
  spawnPickupAt(
    kind: "credit" | "repair" | "overdrive",
    x: number,
    y: number,
    valueOrId?: number | string,
  ): void;
  setPlayerHp(hp: number): void;
  getSceneDataFlag(key: string): boolean;
  spawnEnemyAt(kind: "chaser" | "shooter" | "tank", x: number, y: number): void;
  equipWeapons(weaponIds: [string, string]): void;
  killAllEnemies(): void;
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
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
    .toBe("MenuScene");
  await page.waitForTimeout(250);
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

test("Aegis Capacitor stacks permanently and fills gained shield", async ({ page }) => {
  await startRun(page);
  const result = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.grantPowerUp("aegis-capacitor");
    api.grantPowerUp("aegis-capacitor");
    return api.getSnapshot();
  });
  expect(result.player).not.toBeNull();
  expect(result.player!.maxShield).toBe(110);
  expect(result.player!.shield).toBe(110);
  expect(result.powerUps).toEqual([
    expect.objectContaining({ id: "aegis-capacitor", stacks: 2, remainingMs: null }),
  ]);
});

test("Permanent build cards and Overdrive Triple fire spread and reset cleanly on restart", async ({ page }) => {
  await startRun(page);
  const before = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.grantPowerUp("split-prism");
    api.grantPowerUp("chain-detonation");
    api.grantPowerUp("piercing-core");
    api.grantOverdrive("overdrive-triple");
    return api.getSnapshot();
  });
  const flags = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    return api.getSceneDataFlag("triple-shot-active");
  });
  expect(flags).toBe(true);
  expect(before.powerUps.map((entry) => entry.id)).toEqual(
    expect.arrayContaining(["split-prism", "chain-detonation", "piercing-core"]),
  );
  expect(before.overdrives.map((entry) => entry.id)).toContain("overdrive-triple");

  const projectileDelta = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    const start = api.getSnapshot().projectiles;
    api.fireOnce();
    return api.getSnapshot().projectiles - start;
  });
  // Overdrive Triple (3) x Split Prism (+2 side per copy = 3x3) = 9 projectiles.
  expect(projectileDelta).toBe(9);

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

  const restartedTriple = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    return api.getSceneDataFlag("triple-shot-active");
  });
  expect(restartedTriple).toBe(false);
  const restarted = await snapshot(page);
  expect(restarted.powerUps).toEqual([]);
  expect(restarted.overdrives).toEqual([]);
});

test("Flamethrower scales with kinetic-amp and spawns a fire zone on direct enemy impact", async ({ page }) => {
  await startRun(page);
  const p = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.equipWeapons(["Flamethrower", "PlasmaGun"]);
    api.grantPowerUp("kinetic-amp");
    const player = api.getSnapshot().player!;
    api.spawnEnemyAt("chaser", player.x + 100, player.y);
    return player;
  });

  await page.mouse.move(p.x + 180, p.y);
  await expect
    .poll(async () => Math.abs((await snapshot(page)).player!.aimAngle), { timeout: 2000 })
    .toBeLessThan(0.08);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.fireOnce();
  });

  await expect.poll(async () => (await snapshot(page)).activeFireZones, { timeout: 2000 }).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await snapshot(page)).enemyCount, { timeout: 2000 }).toBe(0);
});

test("ArenaLoot builds Racha, heals via Repair Cell, and pulls distant credits on Pulse Magnet", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    const p = api.getSnapshot().player!;
    api.setPlayerHp(60);
    for (let i = 0; i < 5; i++) {
      api.spawnEnemyAt("shooter", p.x + 320, p.y - 120 + i * 50);
    }
    api.killAllEnemies();
    api.spawnPickupAt("repair", p.x + 28, p.y);
    api.spawnPickupAt("credit", p.x + 360, p.y, 10);
  });

  await expect
    .poll(async () => (await snapshot(page)).combo?.multiplier, { timeout: 2000 })
    .toBe(1.5);
  await expect
    .poll(async () => (await snapshot(page)).player?.hp, { timeout: 2000 })
    .toBe(75);
  expect((await snapshot(page)).arenaPickups!.credits).toBeGreaterThanOrEqual(1);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.grantOverdrive("overdrive-magnet");
  });

  await expect
    .poll(async () => (await snapshot(page)).arenaPickups?.credits, { timeout: 3000 })
    .toBe(0);
});

test("keys 1 and 2 select weapon slots directly and resize preserves totalKills", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    const player = api.getSnapshot().player!;
    api.spawnEnemyAt("chaser", player.x + 120, player.y);
    api.killAllEnemies();
  });

  await expect.poll(async () => (await snapshot(page)).totalKills, { timeout: 2000 }).toBe(1);
  expect((await snapshot(page)).player!.weaponIndex).toBe(0);

  await page.keyboard.press("2");
  await expect.poll(async () => (await snapshot(page)).player!.weaponIndex, { timeout: 2000 }).toBe(1);

  await page.keyboard.press("1");
  await expect.poll(async () => (await snapshot(page)).player!.weaponIndex, { timeout: 2000 }).toBe(0);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1020,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await page.waitForTimeout(250);
  expect((await snapshot(page)).totalKills).toBe(1);
});
