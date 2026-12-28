import { devices, expect, test } from "@playwright/test";
import type { CDPSession, Page } from "@playwright/test";
import { readState } from "./test-helpers";

/*
 * Gate tactil: emula un telefono con touch real (CDP) y verifica la capa de
 * controles: sticks, apuntado persistente, disparo y pausa. La capa se monta
 * con ?touch=1 para no depender de si el navegador reporta (pointer: coarse).
 */
/* Chromium: el gate manda toques por CDP y es el motor donde se probo el Port. */
test.use({ ...devices["iPhone 13"], browserName: "chromium" });

type Point = { x: number; y: number };

const touchEvent = async (cdp: CDPSession, type: string, points: Point[]): Promise<void> => {
  await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : points });
};

const hold = async (cdp: CDPSession, from: Point, to: Point, steps = 6): Promise<void> => {
  await touchEvent(cdp, "touchStart", [from]);
  for (let step = 1; step <= steps; step += 1) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const y = from.y + ((to.y - from.y) * step) / steps;
    await touchEvent(cdp, "touchMove", [{ x, y }]);
  }
};

const center = async (page: Page, selector: string): Promise<Point> => {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`no encontre ${selector}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const tap = async (page: Page, selector: string): Promise<void> => {
  const cdp = await page.context().newCDPSession(page);
  const point = await center(page, selector);
  await touchEvent(cdp, "touchStart", [point]);
  await touchEvent(cdp, "touchEnd", []);
};

/** El iPhone 13 emulado es portrait; el Port se juega en horizontal. */
const LANDSCAPE = { width: 844, height: 390 } as const;

const bootTouch = async (page: Page): Promise<void> => {
  // Sin esto la capa de rotacion tapa el canvas y ningun toque llega al juego.
  await page.setViewportSize(LANDSCAPE);
  await page.goto("/?touch=1");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start());
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
};

test("en tactil aparece la capa de sticks y el HUD cede las esquinas", async ({ page }) => {
  await bootTouch(page);

  await expect(page.locator("body")).toHaveAttribute("data-touch", "true");
  await expect(page.locator("#touch")).toBeVisible();
  await expect(page.locator("#touch-stick-move")).toBeVisible();
  await expect(page.locator("#touch-stick-aim")).toBeVisible();
  await expect(page.locator("#touch-fire")).toBeVisible();
  await expect(page.locator("#touch-swap")).toBeVisible();
  await expect(page.locator("#touch-pause")).toBeVisible();
  /* El boton de audio del HUD chocaria con el pulgar derecho: se consulta en Pausa. */
  await expect(page.locator("#hud-audio")).toBeHidden();
});

test("el stick de marcha mueve al Jugador", async ({ page }) => {
  await bootTouch(page);
  const before = await readState(page);
  const cdp = await page.context().newCDPSession(page);
  const anchor = await center(page, "#touch-stick-move");

  await hold(cdp, anchor, { x: anchor.x + 48, y: anchor.y });
  await page.waitForTimeout(400);
  const during = await readState(page);
  await touchEvent(cdp, "touchEnd", []);

  expect(during.playerX - before.playerX).toBeGreaterThan(1);
});

test("el stick derecho apunta, el apuntado sobrevive al dedo y FIRE mata al Chaser", async ({ page }) => {
  await bootTouch(page);
  const cdp = await page.context().newCDPSession(page);
  const anchor = await center(page, "#touch-stick-aim");

  /* Arrastrar a la derecha: en pantalla la derecha es +x del plano. */
  await hold(cdp, anchor, { x: anchor.x + 44, y: anchor.y });
  await touchEvent(cdp, "touchEnd", []);

  const aim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  expect(aim.x).toBeGreaterThan(0.8);

  const state = await readState(page);
  await page.evaluate(
    ({ x, z }) => window.__NEON_DRIFT_DEBUG__!.spawnEnemyAt("chaser", x, z),
    { x: state.playerX + 6 * aim.x, z: state.playerZ + 6 * aim.z },
  );

  const fire = await center(page, "#touch-fire");
  await touchEvent(cdp, "touchStart", [fire]);
  await expect(page.locator("#touch-fire")).toHaveClass(/is-pressed/);
  await page.waitForFunction((kills) => (window.__NEON_DRIFT__?.kills ?? 0) > kills, state.kills, { timeout: 12000 });
  await touchEvent(cdp, "touchEnd", []);
});

test("pausa tactil congela el bucle y esconde la capa", async ({ page }) => {
  await bootTouch(page);
  await tap(page, "#touch-pause");

  await expect(page.locator("body")).toHaveAttribute("data-screen", "pause");
  await expect(page.locator("#pause")).toBeVisible();
  await expect(page.locator("#touch")).toBeHidden();

  await page.locator("#pause-resume").click();
  await expect(page.locator("body")).toHaveAttribute("data-screen", "run");
  await expect(page.locator("#touch")).toBeVisible();
});
test("el apuntado por mouse vuelve despues de usar el stick tactil", async ({ page }) => {
  await bootTouch(page);
  const cdp = await page.context().newCDPSession(page);
  const anchor = await center(page, "#touch-stick-aim");

  /* El stick derecho toma el mando: a la derecha de la pantalla es +x del plano. */
  await hold(cdp, anchor, { x: anchor.x + 44, y: anchor.y });
  await touchEvent(cdp, "touchEnd", []);
  const touchAim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  expect(touchAim.x).toBeGreaterThan(0.8);

  /* Mover el mouse devuelve el apuntado al puntero sin reiniciar el Run. */
  await page.mouse.move(120, 140);
  await page.waitForTimeout(200);
  const mouseAim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  expect(mouseAim.x).toBeLessThan(0.2);
});
test("en tactil el stick derecho dispara solo y el boton DASH esquiva", async ({ page }) => {
  await bootTouch(page);
  const cdp = await page.context().newCDPSession(page);
  const anchor = await center(page, "#touch-stick-aim");

  /* Apuntar a la derecha y plantar un Chaser ahi: sin tocar FIRE, el arma dispara. */
  await hold(cdp, anchor, { x: anchor.x + 44, y: anchor.y });
  const state = await readState(page);
  await page.evaluate(
    ({ x, z }) => window.__NEON_DRIFT_DEBUG__!.spawnEnemyAt("chaser", x, z),
    { x: state.playerX + 6, z: state.playerZ },
  );
  await page.waitForFunction((kills) => (window.__NEON_DRIFT__?.kills ?? 0) > kills, state.kills, { timeout: 15000 });
  await touchEvent(cdp, "touchEnd", []);

  /* DASH: el boton existe y mueve al Jugador de un tiron, sin stick de marcha. */
  await expect(page.locator("#touch-dash")).toBeVisible();
  const before = await readState(page);
  await tap(page, "#touch-dash");
  await page.waitForTimeout(250);
  const after = await readState(page);
  expect(Math.hypot(after.playerX - before.playerX, after.playerZ - before.playerZ)).toBeGreaterThan(1.2);
});
test("en portrait la capa de rotacion tapa la pantalla", async ({ page }) => {
  // El Port se juega en horizontal: en vertical hay que decirlo, no dejar el canvas roto.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?touch=1");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });
  await expect(page.locator("#rotate")).toBeVisible();

  // Y en horizontal se va sola.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("#rotate")).toBeHidden();
});
