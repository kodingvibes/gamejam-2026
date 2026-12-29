import { expect, test } from "@playwright/test";
import { hudReport, readState, startRun } from "./test-helpers";

/*
 * Gate de la ventana angosta SIN dedo. Va aparte de test-touch.spec.ts porque ese
 * archivo emula un iPhone: ahi el HUD compacto se elige por tener dedo, y este caso
 * comprueba la otra via, que es la que rompia el reporte — una ventana angosta con
 * mouse (o un navegador que no reporta dedo) seguia con el HUD de escritorio, y sus
 * paneles se pisaban entre si (ADR 0024).
 */

test("en una ventana angosta sin dedo el HUD tambien se arma compacto", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRun(page);

  const report = await hudReport(page);
  expect(report.variant).toBe("compact");
  expect(report.overlaps).toEqual([]);
  expect(report.hudPercent).toBeLessThanOrEqual(25);
  expect(report.center).toBe("CANVAS");

  /* Sin dedo no hay capa tactil, y las ranuras y el audio siguen siendo botones. */
  await expect(page.locator("#touch")).toHaveCount(0);
  await expect(page.locator("#hud-audio")).toBeVisible();
  const before = await readState(page);
  await page.locator("#hud-slot-0").click();
  await expect
    .poll(async () => (await readState(page)).activeWeapon)
    .not.toBe(before.activeWeapon);
});

test("en escritorio ancho el HUD es el de siempre y cruza el quiebre al redimensionar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRun(page);

  expect((await hudReport(page)).variant).toBeNull();
  await expect(page.locator("#hud .hud-panel--mobility")).toBeVisible();
  await expect(page.locator("#hud-slots")).toBeVisible();

  /* Cruzar el ancho de quiebre rehace el armado; no puede quedar a medio camino. */
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await hudReport(page)).variant).toBe("compact");
  const narrow = await hudReport(page);
  expect(narrow.overlaps).toEqual([]);
  expect(narrow.hudPercent).toBeLessThanOrEqual(25);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(async () => (await hudReport(page)).variant).toBeNull();
});
