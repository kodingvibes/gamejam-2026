import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/**
 * Menu 3D: la Armeria orbital del ADR 0020.
 *
 * La escena dibuja los Pedestales y esta capa de DOM pone los hotspots encima. Lo que se
 * comprueba es el contrato que el jugador percibe: cinco Pedestales proyectados, la
 * eleccion que llena los dos slots, la Tienda que se abre desde el Menu y la copia que
 * sigue el switch de idioma.
 */
test.use({ locale: "es-AR" });

const boot = async (page: Page): Promise<void> => {
  await page.goto("/");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 40000 });
};

test("el Menu proyecta los cinco Pedestales como hotspots clickeables", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await boot(page);

  await expect(page.locator("#menu")).toBeVisible();
  await expect(page.locator(".menu-hotspot")).toHaveCount(5);
  await expect(page.locator("#menu-records")).toContainText(/partidas/i);

  // Cada hotspot queda encima de su Pedestal: caja propia y dentro de la ventana.
  const boxes = await page.locator(".menu-hotspot").evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height, x: rect.x, y: rect.y };
    }),
  );
  for (const box of boxes) {
    expect(box.width).toBeGreaterThan(40);
    expect(box.height).toBeGreaterThan(40);
    expect(box.x).toBeGreaterThan(-1);
    expect(box.y).toBeGreaterThan(-1);
  }

  // Los hotspots no se enciman: cinco Pedestales, cinco cajas separadas.
  const ordered = boxes.map((box) => box.x).sort((a, b) => a - b);
  for (let index = 1; index < ordered.length; index += 1) {
    expect(ordered[index] - ordered[index - 1]).toBeGreaterThan(20);
  }
  expect(errors).toEqual([]);
});

test("elegir con el teclado llena los dos slots y arranca la Run", async ({ page }) => {
  await boot(page);

  await page.keyboard.press("3");
  await expect(page.locator("#menu-slot-a")).toContainText("Grenade");

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("1");
  await expect(page.locator("#menu-slot-b")).toContainText("Plasma");

  await expect(page.locator("#menu-slot-a")).toContainText("Grenade");
  await page.click("#menu-start");
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.screen() ?? "menu"))
    .toBe("run");
});

test("equipar del mismo Arma en el otro slot intercambia, no duplica", async ({ page }) => {
  await boot(page);

  await page.keyboard.press("2");
  await expect(page.locator("#menu-slot-a")).toContainText("Pulse");
  await expect(page.locator("#menu-slot-b")).toContainText("Plasma");

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("2");
  await expect(page.locator("#menu-slot-b")).toContainText("Pulse");
  await expect(page.locator("#menu-slot-a")).toContainText("Plasma");
});

test("enfocar un Arma dispara la Demo contra los drones", async ({ page }) => {
  await boot(page);
  const before = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.menuShots() ?? 0);

  await page.locator("#menu-weapon-grenade").hover();
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.menuShots() ?? 0))
    .toBeGreaterThan(before);

  // La rafaga es corta: se corta sola en vez de quedar disparando para siempre.
  const burst = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.menuShots() ?? 0);
  await page.waitForTimeout(2200);
  const later = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.menuShots() ?? 0);
  expect(later - burst).toBeLessThanOrEqual(1);
});

test("el Electrico deja rastro visible al disparar la demo", async ({ page }) => {
  await boot(page);
  await page.locator("#menu-weapon-electric").hover();
  // El rayo no tiene proyectil: lo que prueba que salio es la cuña y el rayo al drone.
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.menuCones() ?? 0), { timeout: 4000 })
    .toBeGreaterThan(0);
});

test("al arrancar la Run no queda la musica del Menu sonando debajo", async ({ page }) => {
  await boot(page);
  // El gesto desbloquea el audio y arranca el tema del Menu.
  await page.mouse.click(640, 420);
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.musicTracks() ?? -1), { timeout: 8000 })
    .toBe(1);

  await page.click("#menu-start");
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.screen()), { timeout: 8000 })
    .toBe("run");
  // Durante el cross-fade conviven dos; al terminar, la pista del Menu ya no esta.
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.musicTracksDetail() ?? ""), { timeout: 8000 })
    .not.toContain("menu");
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.musicTracks() ?? -1), { timeout: 8000 })
    .toBe(1);
});

test("el aviso de sonido aparece mientras el navegador no deja sonar", async ({ page }) => {
  await boot(page);
  const hint = page.locator("#menu-audio-hint");

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.forceAudioLock(true));
  await expect(hint).toBeVisible();
  await expect(hint).toContainText(/sonido/i);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.forceAudioLock(false));
  await expect(hint).toBeHidden();
});

test("el Menu abre la Tienda y vuelve al Menu al cerrarla", async ({ page }) => {
  await boot(page);

  await page.click("#menu-shop");
  await expect
    .poll(() => page.evaluate(() => document.body.dataset.screen ?? "menu"))
    .toBe("shop");

  await page.click("#shop-close");
  await expect
    .poll(() => page.evaluate(() => document.body.dataset.screen ?? "menu"))
    .toBe("menu");
  await expect(page.locator("#menu")).toBeVisible();
});

test("Ajustes encima del Menu no miente en dataset.screen y devuelve las teclas", async ({ page }) => {
  await boot(page);
  await page.click("#menu-settings");
  await expect(page.locator("#settings")).toBeVisible();
  // El Menu sigue siendo la Pantalla: Ajustes se dibuja encima, no la reemplaza.
  await expect
    .poll(() => page.evaluate(() => document.body.dataset.screen ?? "menu"))
    .toBe("menu");

  // Mientras Ajustes manda, las flechas son suyas y no cambian el slot del Menu.
  const before = await page.locator("#menu-slot-a").textContent();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#menu-slot-a")).toHaveText(before ?? "");

  await page.keyboard.press("Escape");
  await expect(page.locator("#settings")).toBeHidden();
  await expect(page.locator("#menu")).toBeVisible();
});

test("el switch de idioma cambia la copia del Menu y sobrevive a la recarga", async ({ page }) => {
  await boot(page);
  await expect(page.locator(".menu-subtitle")).toHaveText("Armería orbital");

  await page.click("#menu-lang-en");
  await expect(page.locator(".menu-subtitle")).toHaveText("Orbital armory");

  await page.reload();
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 40000 });
  await expect(page.locator(".menu-subtitle")).toHaveText("Orbital armory");
});
