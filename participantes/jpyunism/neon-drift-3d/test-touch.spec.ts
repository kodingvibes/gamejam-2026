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

/*
 * Geometria de la interfaz tactil: lo que el gate mide y lo que el bug de iPhone
 * rompio (ADR 0024). Un HUD grande o un boton tapado no rompen ningun test de
 * conducta, asi que se mide: area, solapes, tamano de blanco y centro libre.
 */
interface HudReport {
  hudPercent: number;
  overlaps: { hud: string; control: string; px: number }[];
  smallTargets: string[];
  center: string;
  variant: string | null;
}

const hudReport = async (page: Page): Promise<HudReport> =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const box = (sel: string): { x: number; y: number; w: number; h: number } | null => {
      const node = document.querySelector(sel);
      if (node === null) return null;
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    };
    const hudSelectors = [
      "#hud .hud-panel--status",
      "#hud .hud-row--counters",
      "#hud .hud-panel--level",
      "#hud .hud-panel--mobility",
      "#hud-slots",
      "#hud-buffs",
      "#hud-horde",
      "#hud-combo",
    ];
    const controlSelectors = [
      "#touch-stick-move",
      "#touch-stick-aim",
      "#touch-fire",
      "#touch-swap",
      "#touch-dash",
      "#touch-pause",
    ];
    let hudArea = 0;
    const hudBoxes: { sel: string; box: { x: number; y: number; w: number; h: number } }[] = [];
    for (const sel of hudSelectors) {
      const found = box(sel);
      if (found === null) continue;
      hudArea += found.w * found.h;
      hudBoxes.push({ sel, box: found });
    }
    const overlaps: { hud: string; control: string; px: number }[] = [];
    const smallTargets: string[] = [];
    for (const sel of controlSelectors) {
      const control = box(sel);
      if (control === null) continue;
      if (Math.min(control.w, control.h) < 44) smallTargets.push(sel);
      for (const hud of hudBoxes) {
        const x = Math.max(0, Math.min(hud.box.x + hud.box.w, control.x + control.w) - Math.max(hud.box.x, control.x));
        const y = Math.max(0, Math.min(hud.box.y + hud.box.h, control.y + control.h) - Math.max(hud.box.y, control.y));
        const px = x * y;
        if (px > 0) overlaps.push({ hud: hud.sel, control: sel, px });
      }
    }
    const centerNode = document.elementFromPoint(vw / 2, vh / 2);
    return {
      hudPercent: (hudArea / (vw * vh)) * 100,
      overlaps,
      smallTargets,
      center: centerNode === null ? "" : centerNode.tagName,
      variant: document.querySelector("#hud")?.getAttribute("data-variant") ?? null,
    };
  });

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
test("el HUD tactil deja libre el campo y no se come ningun control", async ({ page }) => {
  await bootTouch(page);
  const report = await hudReport(page);

  /* Compacto, chico y sin pisar los pulgares: el reporte de iPhone fue justo esto. */
  expect(report.variant).toBe("compact");
  expect(report.overlaps).toEqual([]);
  expect(report.smallTargets).toEqual([]);
  expect(report.hudPercent).toBeLessThanOrEqual(25);
  expect(report.center).toBe("CANVAS");

  /* Los chips de teclado no existen en un telefono: tapaban DASH y el cambio de Arma. */
  await expect(page.locator("#key-hints")).toBeHidden();
  /* El estado de audio se consulta en Pausa: su boton ya no vive en el HUD tactil. */
  await expect(page.locator("#hud-audio")).toBeHidden();
});

test("el cambio de Arma responde con el pulgar izquierdo apoyado", async ({ page }) => {
  await bootTouch(page);
  const cdp = await page.context().newCDPSession(page);
  const thumb = { x: LANDSCAPE.width * 0.2, y: LANDSCAPE.height * 0.75 };
  const swap = await center(page, "#touch-swap");
  const before = await readState(page);

  /* Dos dedos a la vez: el pulgar moviendo y el otro tocando el cambio de Arma. Ese
     toque es el que en iOS no genera click, y por eso el boton escucha pointerdown. */
  await touchEvent(cdp, "touchStart", [thumb, swap]);
  await page.waitForTimeout(180);
  const after = await readState(page);
  await touchEvent(cdp, "touchEnd", []);

  expect(after.activeWeapon).not.toBe(before.activeWeapon);
  /* Y el toque del boton no abre el stick de apuntado. */
  await expect(page.locator("#touch-stick-aim")).not.toHaveClass(/is-active/);
});

test("en portrait se juega: no hay aviso de giro y el HUD entra igual", async ({ page }) => {
  /* El vertical es jugable (ADR 0024): se retiro la capa que pedia girar. */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?touch=1");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start());
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });

  await expect(page.locator("#rotate")).toHaveCount(0);
  await expect(page.locator("#touch")).toBeVisible();
  const report = await hudReport(page);
  expect(report.overlaps).toEqual([]);
  expect(report.smallTargets).toEqual([]);
  expect(report.hudPercent).toBeLessThanOrEqual(25);
  expect(report.center).toBe("CANVAS");
});
