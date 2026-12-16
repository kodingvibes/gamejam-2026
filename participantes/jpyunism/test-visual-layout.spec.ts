import { expect, test, type Page } from "@playwright/test";

const SHOT_DIR = "/private/var/folders/kd/n19_sdm53fj6b37wk4pg0c380000gn/T/opencode";

async function snapshot(page: Page) {
  return page.evaluate(() => window.__NEON_DRIFT_TEST__!.getSnapshot());
}

async function waitForGame(page: Page) {
  await expect.poll(async () => (await snapshot(page)).scene).toBe("GameScene");
  await expect.poll(async () => (await snapshot(page)).player).not.toBeNull();
}

async function openMenu(page: Page) {
  await page.goto("/");
  await expect.poll(async () => (await snapshot(page)).scene).toBe("MenuScene");
  // The fullscreen prompt is DOM chrome, not game UI; hide it so visual
  // captures show the actual menu underneath.
  await page.evaluate(() =>
    document.getElementById("fs-prompt")?.classList.remove("visible"),
  );
}

function menuGeometry(width: number, height: number) {
  const s = Math.max(0.45, width / 1280);
  const cardW = 180 * s;
  const cardGap = 18 * s;
  const total = 5 * cardW + 4 * cardGap;
  const startX = width / 2 - total / 2 + cardW / 2;
  return {
    s,
    cardW,
    cardY: height * 0.55,
    cardX: (index: number) => startX + index * (cardW + cardGap),
    startY: height * 0.85,
  };
}

async function tap(page: Page, x: number, y: number, id: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id }],
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function selectAndStart(page: Page, touch: boolean) {
  const { width, height } = page.viewportSize()!;
  const g = menuGeometry(width, height);
  if (touch) {
    await tap(page, g.cardX(0), g.cardY, 31);
    await tap(page, g.cardX(2), g.cardY, 32);
    await tap(page, width / 2, g.startY, 33);
  } else {
    await page.mouse.click(g.cardX(0), g.cardY);
    await page.mouse.click(g.cardX(2), g.cardY);
    await page.mouse.click(width / 2, g.startY);
  }
  await waitForGame(page);
}

async function captureFlow(page: Page, label: string, touch: boolean) {
  await openMenu(page);
  await page.screenshot({ path: SHOT_DIR + "/neon-layout-" + label + "-menu.png" });

  await selectAndStart(page, touch);
  await page.evaluate(() => {
    const api = window.__NEON_DRIFT_TEST__!;
    api.prepareCombatReadability();
    api.spawnEnemyType("chaser");
    api.spawnEnemyType("shooter");
    api.spawnEnemyType("tank");
    api.grantPowerUp("kinetic-amp");
    api.grantOverdrive("overdrive-frenzy");
  });
  await page.waitForTimeout(250);
  const hudInfo = await page.evaluate(() => {
    const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("GameScene");
    return scene.hud?.getHudDebugInfo();
  });
  expect(hudInfo?.traysVisible).toBe(true);
  expect(hudInfo?.fontPx ?? 0).toBeGreaterThanOrEqual(11);
  // Phase 5 tactical HUD elements are live and legible in both viewports.
  expect(hudInfo?.driftLabel).toMatch(/DRIFT/);
  expect(hudInfo?.hotSwapLabel).toMatch(/RELEVO/);
  expect(hudInfo?.buildTitle).toMatch(/BUILD · 1 MEJORA/);
  expect(hudInfo?.buildChips ?? "").not.toBe("");
  expect(hudInfo?.comboLabel).toMatch(/RACHA/);
  expect(hudInfo?.overdriveLabel).toMatch(/^OD \d+s$/);
  if (hudInfo?.trays) {
    const { width, height } = page.viewportSize()!;
    for (const r of [hudInfo.trays.mobility, hudInfo.trays.build, hudInfo.trays.status]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(width);
      expect(r.y + r.h).toBeLessThanOrEqual(height);
    }
    expect(hudInfo.trays.mobility.y + hudInfo.trays.mobility.h).toBeLessThan(hudInfo.trays.build.y);
    const intersects = (
      a: { x: number; y: number; w: number; h: number },
      b: { x: number; y: number; w: number; h: number },
    ) =>
      !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    const trays = [hudInfo.trays.mobility, hudInfo.trays.build, hudInfo.trays.status];
    for (let i = 0; i < trays.length; i++) {
      for (let j = i + 1; j < trays.length; j++) {
        expect(intersects(trays[i]!, trays[j]!)).toBe(false);
      }
    }
  }
  await page.screenshot({ path: SHOT_DIR + "/neon-layout-" + label + "-gameplay.png" });

  await page.evaluate(() => window.__NEON_DRIFT_TEST__!.forceLevelUp());
  await expect.poll(async () => (await snapshot(page)).paused).toBe(true);
  await page.screenshot({ path: SHOT_DIR + "/neon-layout-" + label + "-levelup.png" });

  const { width, height } = page.viewportSize()!;
  const s = Math.max(0.45, width / 1280);
  const cardH = Math.max(1, Math.round(90 * s));
  const gap = Math.round(18 * s);
  const totalH = 3 * cardH + 2 * gap;
  const firstY =
    height / 2 - totalH / 2 + Math.round(20 * s) + cardH / 2 + (height < 520 ? 60 : 0);
  if (touch) await tap(page, width / 2, firstY, 34);
  else await page.mouse.click(width / 2, firstY);
  await expect.poll(async () => (await snapshot(page)).paused).toBe(false);

  await page.evaluate(() => window.__NEON_DRIFT_TEST__!.forceGameOver());
  await expect.poll(async () => (await snapshot(page)).scene).toBe("GameOverScene");
  await page.screenshot({ path: SHOT_DIR + "/neon-layout-" + label + "-gameover.png" });
}

test.describe("visual hierarchy desktop", () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test("menus and combat stay readable", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await captureFlow(page, "desktop", false);
    expect(errors).toEqual([]);
  });

  test("alternating resizes rebuild controls without duplicates", async ({ page }) => {
    await openMenu(page);
    await selectAndStart(page, false);
    const cdp = await page.context().newCDPSession(page);
    for (const size of [
      { width: 1000, height: 620 },
      { width: 1440, height: 810 },
      { width: 1280, height: 720 },
    ]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: size.width,
        height: size.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await page.evaluate(() => window.dispatchEvent(new Event("resize")));
      await page.waitForTimeout(180);
      await expect.poll(async () => (await snapshot(page)).scene).toBe("GameScene");
    }
    await page.mouse.click(640, 36);
    await expect.poll(async () => (await snapshot(page)).paused).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await snapshot(page)).paused).toBe(false);
    await expect.poll(async () => (await snapshot(page)).scene).toBe("GameScene");
  });
});

test.describe("visual hierarchy mobile", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });
  test("touch flow stays readable", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await captureFlow(page, "mobile", true);
    expect(errors).toEqual([]);
  });
});
