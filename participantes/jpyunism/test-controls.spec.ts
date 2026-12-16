import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  player: null | {
    x: number;
    y: number;
    hp: number;
    shield: number;
    maxShield: number;
    aimAngle: number;
    shotsFired: number;
    weaponIds: string[];
  };
  wave: null | { current: number };
  paused: boolean;
  driftDash: null | {
    active: boolean;
    invulnerable: boolean;
    cooldownRemainingMs: number;
    totalActivations: number;
    nearMissCount: number;
  };
};

type ControlsApi = {
  getSnapshot(): Snapshot;
  prepareCombatReadability(): void;
  spawnEnemyAt(kind: "chaser" | "shooter" | "tank", x: number, y: number): void;
  setPlayerShield(value: number): void;
};

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: ControlsApi }).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function startRun(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
    .toBe("MenuScene");
  await page.waitForTimeout(250);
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

test("desktop keyboard diagonal has equal axis displacement", async ({ page }) => {
  await startRun(page, 1280, 720);
  const before = await snapshot(page);
  await page.keyboard.down("w");
  await page.keyboard.down("d");
  await page.waitForTimeout(320);
  await page.keyboard.up("w");
  await page.keyboard.up("d");
  const after = await snapshot(page);
  const dx = Math.abs(after.player!.x - before.player!.x);
  const dy = Math.abs(after.player!.y - before.player!.y);
  expect(dx).toBeGreaterThan(10);
  expect(Math.abs(dx - dy)).toBeLessThan(8);
});

test("holding desktop pointer fires more than once", async ({ page }) => {
  await startRun(page, 1280, 720);
  const before = await snapshot(page);
  await page.mouse.move(1000, 360);
  await page.mouse.down();
  await page.waitForTimeout(480);
  await page.mouse.up();
  const after = await snapshot(page);
  expect(after.player!.shotsFired - before.player!.shotsFired).toBeGreaterThan(1);
});

test("SPACE triggers Drift Dash through a chaser with i-frames and Near-Miss reward", async ({ page }) => {
  await startRun(page, 1280, 720);
  const before = await page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: ControlsApi }).__NEON_DRIFT_TEST__;
    api.prepareCombatReadability();
    api.setPlayerShield(10);
    const snap = api.getSnapshot();
    api.spawnEnemyAt("chaser", snap.player!.x + 30, snap.player!.y);
    return snap;
  });

  await page.keyboard.down("d");
  await page.keyboard.press("Space");
  await page.waitForTimeout(220);
  await page.keyboard.up("d");

  const after = await snapshot(page);
  expect(after.driftDash!.totalActivations).toBe(1);
  expect(after.driftDash!.nearMissCount).toBe(1);
  expect(after.player!.x - before.player!.x).toBeGreaterThan(70);
  expect(after.player!.hp).toBe(before.player!.hp);
  expect(after.player!.shield).toBeGreaterThanOrEqual(16);
  expect(after.driftDash!.cooldownRemainingMs).toBeLessThanOrEqual(2200);
});

test.describe("touch controls", () => {
  test.use({ hasTouch: true, viewport: { width: 667, height: 375 } });

  test("deflecting the right stick auto-fires repeatedly while small deflections aim without firing", async ({ page }) => {
    await startRun(page, 667, 375);
    const before = await snapshot(page);
    const cdp = await page.context().newCDPSession(page);
    const stickX = 667 - 120;
    const stickY = 375 - 120;

    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: stickX, y: stickY, id: 9 }],
    });
    // 12px / 50px = 0.24 (> 0.15 deadzone, < 0.35 auto-fire threshold)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: stickX, y: stickY - 12, id: 9 }],
    });
    await page.waitForTimeout(360);
    const aimedOnly = await snapshot(page);
    expect(aimedOnly.player!.aimAngle).toBeCloseTo(-Math.PI / 2, 1);
    expect(aimedOnly.player!.shotsFired).toBe(before.player!.shotsFired);

    // 35px / 50px = 0.70 (>= 0.35 auto-fire threshold)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: stickX, y: stickY - 35, id: 9 }],
    });
    await page.waitForTimeout(480);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    const after = await snapshot(page);
    expect(after.player!.shotsFired - before.player!.shotsFired).toBeGreaterThan(1);
  });

  test("releasing the right stick preserves aim", async ({ page }) => {
    await startRun(page, 667, 375);
    const before = await snapshot(page);
    const cdp = await page.context().newCDPSession(page);
    const x = 667 - 120;
    const startY = 375 - 120;
    const aimedY = 375 - 190;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y: startY, id: 7 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: aimedY, id: 7 }],
    });
    await page.waitForTimeout(150);
    const aimed = await snapshot(page);
    expect(aimed.player!.aimAngle).toBeCloseTo(-Math.PI / 2, 1);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.waitForTimeout(250);
    const released = await snapshot(page);
    expect(Math.abs(released.player!.aimAngle - aimed.player!.aimAngle)).toBeLessThan(0.001);
    expect(released.player!.aimAngle).not.toBeCloseTo(before.player!.aimAngle, 2);
  });

  test("tapping DRIFT triggers Drift Dash without stealing right-stick aim", async ({ page }) => {
    await startRun(page, 667, 375);
    const cdp = await page.context().newCDPSession(page);
    const stickX = 667 - 120;
    const stickY = 375 - 120;
    const driftX = 667 - 60;
    const driftY = 375 - 200;

    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: stickX, y: stickY, id: 7 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: stickX, y: stickY - 35, id: 7 }],
    });
    await page.waitForTimeout(140);
    expect((await snapshot(page)).player!.aimAngle).toBeCloseTo(-Math.PI / 2, 1);

    // Second touch on DRIFT (same right half) must trigger Drift Dash without re-anchoring aim stick.
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: stickX, y: stickY - 35, id: 7 },
        { x: driftX, y: driftY, id: 9 },
      ],
    });
    await page.waitForTimeout(120);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [{ x: stickX, y: stickY - 35, id: 7 }],
    });

    const duringAim = await snapshot(page);
    expect(duringAim.driftDash!.totalActivations).toBe(1);
    expect(duringAim.player!.aimAngle).toBeCloseTo(-Math.PI / 2, 1);

    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  });
});
