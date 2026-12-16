import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  wave: null | { current: number };
  powerUps: Array<{ id: string; remainingMs: number | null }>;
  activeCombatFx: number;
  paused: boolean;
  enemyCount: number;
  eliteCount: number;
  enemyProjectiles: number;
  chargingShooters: number;
  pendingSpawns: number;
  projectiles: number;
  activeFireZones: number;
  totalKills: number;
  player: null | {
    hp: number;
    x: number;
    y: number;
    aimAngle: number;
    weaponIndex: number;
    shotsFired: number;
  };
  hotSwap: null | {
    ready: boolean;
    buffActive: boolean;
    cooldownRemainingMs: number;
    totalActivations: number;
  };
  combustionCount: number;
  arcChainCount: number;
  arenaPickups: null | { total: number; credits: number; repairs: number; overdrives: number };
};

type CombatApi = {
  getSnapshot(): Snapshot;
  forceGameOver(): void;
  prepareCombatReadability(): void;
  spawnShooter(): void;
  spawnEnemyAt(kind: "chaser" | "shooter" | "tank", x: number, y: number): void;
  spawnEliteAt(
    kind: "chaser" | "shooter" | "tank",
    eliteKind: "swift" | "burst" | "armored",
    x: number,
    y: number,
  ): void;
  spawnPillarAt(x: number, y: number, size?: number): void;
  equipWeapons(weaponIds: [string, string]): void;
  grantPowerUp(id: string): void;
  fireOnce(): void;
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

test("pillars block shooter line of sight and stop projectiles without bounce", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.equipWeapons(["PlasmaGun", "PulseRifle"]);
    const p = api.getSnapshot().player!;
    api.spawnPillarAt(p.x + 90, p.y, 32);
    api.spawnEnemyAt("shooter", p.x + 180, p.y);
  });

  await page.waitForTimeout(650);
  const blocked = await getSnapshot(page);
  expect(blocked.chargingShooters).toBe(0);
  expect(blocked.enemyProjectiles).toBe(0);

  const px = blocked.player!.x;
  const py = blocked.player!.y;
  await page.mouse.move(px + 200, py);
  await expect
    .poll(async () => Math.abs((await getSnapshot(page)).player!.aimAngle), { timeout: 2000 })
    .toBeLessThan(0.08);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.fireOnce();
  });
  await expect.poll(async () => (await getSnapshot(page)).projectiles, { timeout: 1000 }).toBe(1);
  await expect.poll(async () => (await getSnapshot(page)).projectiles, { timeout: 1500 }).toBe(0);
  expect(pageErrors).toEqual([]);
});

test("bouncing-shots reflects off pillars instead of destroying on impact", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  const snap = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.equipWeapons(["PlasmaGun", "PulseRifle"]);
    api.grantPowerUp("bouncing-shots");
    const p = api.getSnapshot().player!;
    api.spawnPillarAt(p.x + 80, p.y, 32);
    return p;
  });

  await page.mouse.move(snap.x + 200, snap.y);
  await expect
    .poll(async () => Math.abs((await getSnapshot(page)).player!.aimAngle), { timeout: 2000 })
    .toBeLessThan(0.08);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.fireOnce();
  });
  await page.waitForTimeout(260);
  // 500 px/s reaches a pillar 80 px away in 160 ms and would be destroyed without bounce;
  // reflected projectile remains active within its 400 px post-bounce range.
  expect((await getSnapshot(page)).projectiles).toBeGreaterThanOrEqual(1);
  expect(pageErrors).toEqual([]);
});

test("bouncing-shots smart-ricochets between enemies in a single shot", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  const snap = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.equipWeapons(["PlasmaGun", "PulseRifle"]);
    api.grantPowerUp("bouncing-shots");
    return api.getSnapshot().player!;
  });

  await page.mouse.move(snap.x, snap.y + 190);
  await expect
    .poll(async () => Math.abs((await getSnapshot(page)).player!.aimAngle - Math.PI / 2), {
      timeout: 2000,
    })
    .toBeLessThan(0.08);

  const shotsBefore = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    const p = api.getSnapshot().player!;
    api.spawnEnemyAt("shooter", p.x, p.y + 190);
    api.spawnEnemyAt("shooter", p.x + 75, p.y + 175);
    const before = api.getSnapshot().player!.shotsFired;
    api.fireOnce();
    return before;
  });

  await expect.poll(async () => (await getSnapshot(page)).enemyCount, { timeout: 2000 }).toBe(0);
  expect((await getSnapshot(page)).player!.shotsFired - shotsBefore).toBe(1);
  expect(pageErrors).toEqual([]);
});

test("Flamethrower burn + Hot-Swap PlasmaGun detonates Combustion AoE", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  const p = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.equipWeapons(["Flamethrower", "PlasmaGun"]);
    return api.getSnapshot().player!;
  });

  await page.mouse.move(p.x + 180, p.y);
  await expect
    .poll(async () => Math.abs((await getSnapshot(page)).player!.aimAngle), { timeout: 2000 })
    .toBeLessThan(0.08);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    const player = api.getSnapshot().player!;
    api.spawnEnemyAt("tank", player.x + 110, player.y);
    api.fireOnce();
  });

  await expect
    .poll(async () => (await getSnapshot(page)).activeFireZones, { timeout: 2000 })
    .toBeGreaterThanOrEqual(1);

  await page.keyboard.press("q");
  await expect
    .poll(async () => {
      const s = await getSnapshot(page);
      return s.player?.weaponIndex === 1 && s.hotSwap?.buffActive === true;
    }, { timeout: 2000 })
    .toBe(true);
  expect((await getSnapshot(page)).hotSwap!.totalActivations).toBe(1);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    const player = api.getSnapshot().player!;
    // Off-axis shooter inside 56 px Combustion blast radius around the burning tank (~x+92, y).
    api.spawnEnemyAt("shooter", player.x + 92, player.y + 34);
    api.fireOnce();
  });

  await expect.poll(async () => (await getSnapshot(page)).combustionCount, { timeout: 2000 }).toBe(1);
  await expect.poll(async () => (await getSnapshot(page)).totalKills, { timeout: 2000 }).toBeGreaterThanOrEqual(1);
  const after = await getSnapshot(page);
  expect(after.hotSwap!.buffActive).toBe(false);
  expect(pageErrors).toEqual([]);
});

test("ElectricBeam shock + PlasmaGun triggers Arc Chain onto nearby enemies", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  const p = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.equipWeapons(["ElectricBeam", "PlasmaGun"]);
    return api.getSnapshot().player!;
  });

  await page.mouse.move(p.x + 160, p.y);
  await expect
    .poll(async () => Math.abs((await getSnapshot(page)).player!.aimAngle), { timeout: 2000 })
    .toBeLessThan(0.08);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    const player = api.getSnapshot().player!;
    api.spawnEnemyAt("tank", player.x + 160, player.y);
    // Outside ±12° beam cone and Plasma path, inside 150 px Arc Chain radius of the tank.
    api.spawnEnemyAt("shooter", player.x + 170, player.y + 85);
    api.spawnEnemyAt("shooter", player.x + 170, player.y - 85);
    api.fireOnce();
  });

  expect((await getSnapshot(page)).enemyCount).toBe(3);

  await page.keyboard.press("q");
  await expect
    .poll(async () => (await getSnapshot(page)).player?.weaponIndex, { timeout: 2000 })
    .toBe(1);

  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.fireOnce();
  });

  await expect.poll(async () => (await getSnapshot(page)).arcChainCount, { timeout: 2000 }).toBe(1);
  await expect.poll(async () => (await getSnapshot(page)).enemyCount, { timeout: 2000 }).toBe(1);
  expect(pageErrors).toEqual([]);
});

test("Elite enemies drop a guaranteed Overdrive Capsule and update eliteCount", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await startRun(page);
  await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: CombatApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    const p = api.getSnapshot().player!;
    api.spawnEliteAt("tank", "armored", p.x + 150, p.y);
  });

  const beforeKill = await getSnapshot(page);
  expect(beforeKill.eliteCount).toBe(1);
  expect(beforeKill.arenaPickups!.overdrives).toBe(0);

  await runCommand(page, "killAllEnemies");
  await expect.poll(async () => (await getSnapshot(page)).eliteCount, { timeout: 2000 }).toBe(0);
  await expect
    .poll(async () => (await getSnapshot(page)).arenaPickups?.overdrives ?? 0, { timeout: 2000 })
    .toBe(1);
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
