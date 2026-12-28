import { expect, test } from "@playwright/test";
import { readState, startRun } from "./test-helpers";

/*
 * Partida larga: no busca un caso puntual, busca que el Run entero se sostenga.
 * Es el unico caso que deja correr oleadas, elites, botin, racha y Mejoras de verdad.
 */
test("una partida larga no rompe el estado ni ensucia la consola", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push("console: " + message.text());
  });

  await startRun(page);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.autoFire(true));

  // Un jugador apunta: sin mover el puntero el apuntado queda fijo y el Auto-fire no
  // engancha a nadie. Barrer la mira es parte de jugar.
  const view = page.viewportSize() ?? { width: 1280, height: 720 };
  // Y se mueve: quieto, una Oleada lo encierra. Kiting basico, como se juega.
  const keys = ["KeyW", "KeyD", "KeyS", "KeyA"];
  let held = "";
  const kills: number[] = [];
  for (let tick = 0; tick < 16; tick += 1) {
    if (tick % 4 === 0) {
      if (held !== "") await page.keyboard.up(held);
      held = keys[(tick / 4) % keys.length];
      await page.keyboard.down(held);
    }
    const angle = (tick / 8) * Math.PI;
    await page.mouse.move(
      view.width / 2 + Math.cos(angle) * view.width * 0.28,
      view.height / 2 + Math.sin(angle) * view.height * 0.28,
    );
    await page.waitForTimeout(1200);
    const state = await readState(page);
    // Ningun numero visible puede quedar en NaN o Infinity.
    for (const value of [state.hp, state.shield, state.coins, state.playerX, state.playerZ, state.comboMultiplier]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    kills.push(state.kills);
    if (state.levelingUp) await page.locator(".levelup-card").first().click();
  }

  if (held !== "") await page.keyboard.up(held);
  const running = await readState(page);
  // Sobrevivir veinte segundos de Oleada real y matar algo es la vara del caso.
  expect(running.alive).toBe(true);
  expect(running.kills).toBeGreaterThan(0);
  expect(running.wave).toBeGreaterThanOrEqual(1);
  expect(running.combo).toBeGreaterThanOrEqual(0);

  // El Level-up se ejercita aparte: un Jugador quieto no siempre llega a ocho bajas.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.forceLevelUp());
  await expect(page.locator("#levelup")).toBeVisible();
  const beforePick = await readState(page);
  await page.locator(".levelup-card").first().click();
  await page.waitForFunction(
    (level) => (window.__NEON_DRIFT__?.level ?? 0) > level,
    beforePick.level,
    { timeout: 5000 },
  );

  expect(errors).toEqual([]);
});
