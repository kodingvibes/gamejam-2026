import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  player: null | { x: number; y: number; hp: number; aimAngle: number; shotsFired: number; weaponIds: string[] };
  wave: null | { current: number };
  paused: boolean;
};

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: { getSnapshot(): Snapshot } }).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function startRun(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(1000);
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

test.describe("touch controls", () => {
  test.use({ hasTouch: true, viewport: { width: 667, height: 375 } });

  test("holding FIRE fires repeatedly without moving the aim", async ({ page }) => {
    await startRun(page, 667, 375);
    const before = await snapshot(page);
    const cdp = await page.context().newCDPSession(page);
    const x = 667 - 60;
    const y = 375 - 200;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 9 }],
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
});
