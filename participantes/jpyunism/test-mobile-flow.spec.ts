import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  player: null | {
    weaponIndex: number;
    weaponIds: string[];
  };
  paused: boolean;
};

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const api = (window as unknown as {
      __NEON_DRIFT_TEST__: { getSnapshot(): Snapshot };
    }).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function force(page: Page, action: "forceGameOver" | "forceLevelUp"): Promise<void> {
  await page.evaluate((name) => {
    const api = (window as unknown as {
      __NEON_DRIFT_TEST__: Record<string, () => void>;
    }).__NEON_DRIFT_TEST__;
    api[name]();
  }, action);
}

test.describe("touch-only run flow", () => {
  test.use({ hasTouch: true, viewport: { width: 667, height: 375 } });

  test("can start, switch weapons, pause, level up, shop and restart with the same loadout", async ({ page }) => {
    const width = 667;
    const height = 375;
    const s = Math.max(0.45, width / 1280);
    const cardW = 180 * s;
    const gap = 18 * s;
    const total = 5 * cardW + 4 * gap;
    const startX = width / 2 - total / 2 + cardW / 2;
    const rowY = height * 0.55;

    await page.goto("/");
    await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
    await page.waitForTimeout(1000);

    // Pulse Rifle is the third card, Grenade Launcher the second.
    await page.mouse.click(startX + 2 * (cardW + gap), rowY);
    await page.mouse.click(startX + (cardW + gap), rowY);
    await page.mouse.click(width / 2, height * 0.85);
    await expect
      .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
      .toBe("GameScene");

    // Bottom weapon slots are centered; tap the inactive (second) one.
    const slotW = 100 * s;
    const slotGap = 10 * s;
    const slotsX = (width - (slotW * 2 + slotGap)) / 2;
    await page.mouse.click(slotsX + slotW + slotGap + slotW / 2, height - 20 * s);
    await expect.poll(async () => (await snapshot(page)).player?.weaponIndex).toBe(1);

    // Pause target sits under the top-center coins readout.
    await page.mouse.click(width / 2, 46);
    await expect.poll(async () => (await snapshot(page)).paused).toBe(true);

    // Resume target sits below the settings panel.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: width / 2, y: height - 36, id: 21 }],
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await snapshot(page)).paused).toBe(false);

    await force(page, "forceLevelUp");
    await expect.poll(async () => (await snapshot(page)).paused).toBe(true);

    // First power-up card center (card geometry mirrors PowerUpSelect).
    const cardH = 90 * s;
    const cardGap = 18 * s;
    const choices = 3;
    const totalH = choices * cardH + (choices - 1) * cardGap;
    const top = height / 2 - totalH / 2 + 20 * s + (height < 520 ? 60 : 0);
    await page.mouse.click(width / 2, top + cardH / 2);
    await expect.poll(async () => (await snapshot(page)).paused).toBe(false);
    expect((await snapshot(page)).powerUps.length).toBe(1);

    await force(page, "forceGameOver");
    await expect
      .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
      .toBe("GameOverScene");

    // Upgrades opens the shop; its close action sits at the panel bottom.
    const actionH = Math.max(48, Math.round(44 * s));
    const actionStep = Math.max(actionH + 8, Math.round(56 * s));
    const upgradesY = Math.round(360 * s) + actionStep * 2;
    await page.mouse.click(width / 2, upgradesY);
    await page.waitForTimeout(150);
    await page.mouse.click(width / 2, height / 2 + 20 * s + 150 * s);
    await page.waitForTimeout(150);

    await page.mouse.click(width / 2, 360 * s);
    await expect
      .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", { timeout: 5000 })
      .toBe("GameScene");
    const restarted = await snapshot(page);
    expect(restarted.player?.weaponIds).toEqual(["PulseRifle", "GrenadeLauncher"]);
    expect(restarted.player?.weaponIndex).toBe(0);
  });
});
