import { test, expect } from "@playwright/test";
import { readState, startRun } from "./test-helpers";

test("los tres arquetipos aparecen y el Shooter hace dano a distancia", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("shooter", 7);
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("tank", 8);
  });

  await page.waitForFunction(
    () => {
      const kinds = window.__NEON_DRIFT_DEBUG__?.enemyKinds() ?? [];
      return kinds.includes("shooter") && kinds.includes("tank");
    },
    null,
    { timeout: 10000 },
  );

  const before = await readState(page);
  await page.waitForFunction(
    (start) => {
      const state = window.__NEON_DRIFT__;
      if (!state) return false;
      return state.shield + state.hp < start;
    },
    before.shield + before.hp,
    { timeout: 30000 },
  );

  expect((await readState(page)).alive).toBe(true);
});

test("Q cambia de Arma y el HUD marca el slot activo", async ({ page }) => {
  await startRun(page);

  const before = await readState(page);
  expect(before.activeWeapon).toBe(0);
  await expect(page.locator("#hud-slot-0")).toHaveClass(/active/);

  await page.keyboard.press("KeyQ");
  const after = await readState(page);
  expect(after.activeWeapon).toBe(1);
  await expect(page.locator("#hud-slot-1")).toHaveClass(/active/);
  await expect(page.locator("#hud-slot-0")).not.toHaveClass(/active/);
});

test("la Experiencia abre el level-up y la opcion elegida se aplica", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.forceLevelUp());
  await expect(page.locator("#levelup")).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("levelup");
  await expect(page.locator("#levelup-option-0")).toBeVisible();

  const level = (await readState(page)).level;
  await page.click("#levelup-option-0");
  await expect(page.locator("#levelup")).toBeHidden();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("run");

  const after = await readState(page);
  expect(after.level).toBeGreaterThan(level);
  expect(after.levelingUp).toBe(false);
});

test("el Escudo absorbe antes que la vida y respeta los i-frames", async ({ page }) => {
  await startRun(page);

  const before = await readState(page);
  expect(before.shield).toBe(before.maxShield);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hurtPlayer(10));
  // El snapshot se publica en el frame siguiente: hay que esperarlo, no leerlo al toque.
  await page.waitForFunction(
    (start) => (window.__NEON_DRIFT__?.shield ?? start) < start,
    before.shield,
    { timeout: 5000 },
  );
  const hit = await readState(page);
  expect(hit.hp).toBe(before.hp);
  expect(hit.shield).toBe(before.shield - 10);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hurtPlayer(10));
  await page.waitForTimeout(150);
  const ignored = await readState(page);
  expect(ignored.shield).toBe(hit.shield);

  await page.waitForTimeout(700);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hurtPlayer(10));
  await page.waitForFunction(
    (start) => (window.__NEON_DRIFT__?.shield ?? start) < start,
    hit.shield,
    { timeout: 5000 },
  );
  const again = await readState(page);
  expect(again.shield).toBe(hit.shield - 10);
});

test("la muerte va al Game Over y la Tienda compra una Mejora", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.grantCoins(1000);
    window.__NEON_DRIFT_DEBUG__?.hurtPlayer(500);
  });
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === false, null, { timeout: 10000 });
  await expect(page.locator("#gameover")).toBeVisible();
  await expect(page.locator("#gameover-coins")).toBeVisible();

  await page.click("#gameover-shop");
  await expect(page.locator("#shop")).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("shop");

  const coinsBefore = await page.locator("#shop-coins").innerText();
  await page.click("#shop-buy-damage");
  await page.waitForFunction(
    (previous) => document.querySelector("#shop-coins")?.textContent !== previous,
    coinsBefore,
    { timeout: 5000 },
  );

  const meta = await page.evaluate(() => localStorage.getItem("neon-drift-3d:meta"));
  expect(meta ?? "").toContain("damage");

  await page.click("#shop-close");
  await expect(page.locator("#gameover")).toBeVisible();
});

test("Escape pausa la Run y reanudar la devuelve", async ({ page }) => {
  await startRun(page);

  await page.keyboard.press("Escape");
  await expect(page.locator("#pause")).toBeVisible();
  expect((await readState(page)).paused).toBe(true);
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("pause");

  await page.click("#pause-resume");
  await expect(page.locator("#pause")).toBeHidden();
  expect((await readState(page)).paused).toBe(false);
});
