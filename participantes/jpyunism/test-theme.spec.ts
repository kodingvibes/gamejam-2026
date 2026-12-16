import { expect, test, type Page } from "@playwright/test";

/**
 * E2E coverage for the selectable visual themes:
 *   1. Picking a theme in the menu settings persists and re-skins the menu.
 *   2. Switching themes from the pause overlay repaints the live run.
 *
 * The theme buttons live inside the settings panel: at 1280x800 the panel is
 * centred and the three buttons sit around y = 482, x = 530 / 640 / 749.
 */

async function snapshot(page: Page) {
  return page.evaluate(() => {
    const api = (
      window as unknown as {
        __NEON_DRIFT_TEST__: {
          getSnapshot(): { scene: string; paused: boolean };
        };
      }
    ).__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function setStoredTheme(page: Page, theme: string) {
  await page.goto("/");
  await page.evaluate((value) => {
    localStorage.setItem("neon-drift:theme", JSON.stringify({ theme: value }));
  }, theme);
}

async function openMenu(page: Page) {
  await page.goto("/");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("MenuScene");
  await page.evaluate(() => {
    const prompt = document.getElementById("fs-prompt");
    if (prompt) {
      prompt.classList.remove("visible");
      prompt.style.display = "none";
    }
  });
}

async function startSynthRun(page: Page) {
  const { width, height } = page.viewportSize()!;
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
    .poll(async () => (await snapshot(page)).scene, { timeout: 5000 })
    .toBe("GameScene");
}

test("theme picker persists and re-skins the menu", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setStoredTheme(page, "synthwave");
  await openMenu(page);
  await page.waitForTimeout(400);

  // Open settings (bottom-right hit zone) and click COMIC JUICE.
  await page.mouse.click(1280 - 76, 800 - 26);
  await page.waitForTimeout(300);
  const panelVisible = await page.evaluate(() => {
    const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("MenuScene");
    return !!scene.settingsPanel?.isVisible();
  });
  expect(panelVisible).toBe(true);

  await page.mouse.click(749, 482);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem("neon-drift:theme")))
    .toBe('{"theme":"comic"}');

  // The theme change restarts the menu scene and reopens the settings panel
  // on its next create; poll until that restart has happened.
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
          .__game.scene.getScene("MenuScene");
        return !!scene.settingsPanel?.isVisible();
      }),
    )
    .toBe(true);
});

test("switching theme from pause repaints the live run", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setStoredTheme(page, "synthwave");
  await openMenu(page);
  await startSynthRun(page);
  await page.waitForTimeout(600);

  const before = await page.evaluate(() => {
    const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("GameScene");
    return scene.player.texture.key as string;
  });
  expect(before).toBe("player-synthwave");

  // Pause with ESC (settings panel opens over the pause overlay).
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await snapshot(page)).paused).toBe(true);
  await page.waitForTimeout(300);

  // Switch to NEON NOIR.
  await page.mouse.click(640, 482);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem("neon-drift:theme")))
    .toBe('{"theme":"noir"}');
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
          .__game.scene.getScene("GameScene");
        return scene.player.texture.key as string;
      }),
    )
    .toBe("player-noir");

  const panelVisible = await page.evaluate(() => {
    const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("GameScene");
    const info = scene.hud?.getHudDebugInfo();
    return !!scene.settingsPanel?.isVisible() && !!scene.hud && info?.traysVisible && info?.themeId === "noir" && (info?.fontPx ?? 0) >= 11;
  });
  expect(panelVisible).toBe(true);
  const noirHud = await page.evaluate(() => {
    const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("GameScene");
    return scene.hud?.getHudDebugInfo();
  });
  expect(noirHud?.driftLabel).toMatch(/DRIFT/);
  expect(noirHud?.hotSwapLabel).toMatch(/RELEVO/);
  expect(noirHud?.buildTitle).toMatch(/BUILD/);
  expect(noirHud?.comboLabel).toMatch(/RACHA/);

  // Also test switching to COMIC JUICE live so all 3 themes verify HUD rebuild.
  await page.mouse.click(749, 482);
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem("neon-drift:theme")))
    .toBe('{"theme":"comic"}');
  const comicHud = await page.evaluate(() => {
    const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("GameScene");
    return scene.hud?.getHudDebugInfo();
  });
  expect(comicHud?.traysVisible).toBe(true);
  expect(comicHud?.themeId).toBe("comic");
  expect(comicHud?.fontPx ?? 0).toBeGreaterThanOrEqual(11);
  expect(comicHud?.driftLabel).toMatch(/DRIFT/);
  expect(comicHud?.hotSwapLabel).toMatch(/RELEVO/);
  expect(comicHud?.buildTitle).toMatch(/BUILD/);
  expect(comicHud?.comboLabel).toMatch(/RACHA/);

  // ESC resumes the live run.
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await snapshot(page)).paused, { timeout: 3000 }).toBe(false);
});

test("comic level-up cards stay upright so wrapped text is not clipped", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setStoredTheme(page, "comic");
  await openMenu(page);
  await page.waitForFunction(() => Boolean((window as unknown as { __NEON_DRIFT_TEST__?: unknown }).__NEON_DRIFT_TEST__));
  await page.evaluate(() => {
    const menu = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
      .__game.scene.getScene("MenuScene");
    if (menu) {
      const sel: string[] = menu.selectedWeapons ?? [];
      if (!sel.includes("PlasmaGun")) menu.toggleWeapon("PlasmaGun");
      if (!sel.includes("GrenadeLauncher")) menu.toggleWeapon("GrenadeLauncher");
      menu.tryStartRun();
    }
  });
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameScene");
  await page.evaluate(() => {
    (window as unknown as { __NEON_DRIFT_TEST__: { forceLevelUp(): void } }).__NEON_DRIFT_TEST__.forceLevelUp();
  });
  // Rotated Phaser 4 containers clip multi-line word-wrapped Text in WebGL, so
  // comic level-up cards must stay unrotated to keep every description legible.
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const scene = (window as unknown as { __game: { scene: { getScene: (k: string) => any } } })
          .__game.scene.getScene("GameScene");
        const roots = scene.children.list.filter(
          (c: any) => c.type === "Container" && c.depth >= 2000,
        );
        const rotated: number[] = [];
        const visit = (obj: any) => {
          if (obj.type === "Container") {
            if (Math.abs(obj.angle) > 0.01) rotated.push(obj.angle);
            obj.list.forEach(visit);
          }
        };
        roots.forEach(visit);
        return rotated.length;
      }),
      { timeout: 3000 },
    )
    .toBe(0);
});
