import { expect, test } from "@playwright/test";
import { readState, startRun } from "./test-helpers";

/*
 * Arte de las Armas (ADR 0021 y ADR 0022): el HUD y las cartas del Level-up muestran el
 * prop de cada Arma como PNG, no como un dibujo aparte. Lo que se exige aca es el contrato
 * visible: una `<img>` por ranura con un `data:image/png` ya decodificado, y una carta de
 * Evolucion con el prop del Arma que evoluciona. El icono sale del PNG de Blender
 * compuesto sobre el fondo del juego; sin icono el slot se queda con el nombre: eso es
 * degradar, no romper.
 */

/** La captura renderiza una vez por Arma y el primer frame puede tardar: se espera. */
const ART_TIMEOUT = 15000;

test("las ranuras del HUD y las cartas de Evolucion muestran el prop del Arma", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));

  await startRun(page);

  // Ranura 0: el Arma del Loadout por defecto. Se espera a que el PNG este decodificado,
  // no solo puesto en el src: un data URL roto tambien empieza con data:image/png.
  await page.waitForFunction(
    () => {
      const image = document.querySelector("#hud-slot-0 .hud-slot-art");
      if (!(image instanceof HTMLImageElement) || image.hidden) return false;
      return (image.getAttribute("src") ?? "").startsWith("data:image/png") && image.naturalWidth > 0;
    },
    null,
    { timeout: ART_TIMEOUT },
  );

  const slotArt = await page.evaluate(() => {
    const read = (index: number) => {
      const image = document.querySelector("#hud-slot-" + index + " .hud-slot-art");
      if (!(image instanceof HTMLImageElement)) return null;
      return {
        hidden: image.hidden,
        src: image.src.slice(0, 22),
        width: image.naturalWidth,
        height: image.naturalHeight,

      };
    };
    return { first: read(0), second: read(1) };
  });

  expect(slotArt.first).not.toBeNull();
  expect(slotArt.first!.hidden).toBe(false);
  expect(slotArt.first!.src).toBe("data:image/png;base64,");
  // Cuadrado y del tamano de la captura: el icono no se estira.
  expect(slotArt.first!.width).toBe(slotArt.first!.height);
  expect(slotArt.first!.width).toBeGreaterThan(16);
  // La segunda ranura del Loadout tiene su propio Arma y su propio PNG.
  expect(slotArt.second?.hidden).toBe(false);
  expect(slotArt.second?.src).toBe("data:image/png;base64,");

  // Los dos iconos son la composicion de 256 px del PNG de Blender. Cuando la captura era
  // runtime median 128: el tamano delata de donde salio el icono sin leer el codigo.
  expect(slotArt.first!.width).toBe(256);
  expect(slotArt.second?.width).toBe(256);

  // Evolucion de Arma: desde el nivel de las Evoluciones, la ultima carta es una.
  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__!.setLevel(5);
    window.__NEON_DRIFT_DEBUG__!.forceLevelUp();
  });
  await expect(page.locator("#levelup")).toBeVisible();

  await page.waitForFunction(
    () => {
      const art = document.querySelector("#levelup .levelup-card[data-powerup^='evo:'] .levelup-art");
      if (!(art instanceof HTMLImageElement) || art.hidden) return false;
      return (art.getAttribute("src") ?? "").startsWith("data:image/png") && art.naturalWidth > 0;
    },
    null,
    { timeout: ART_TIMEOUT },
  );

  // Las Mejoras Permanentes no llevan prop: no hay Arma detras de ellas.
  const cards = await page.evaluate(() => {
    return Array.from(document.querySelectorAll("#levelup .levelup-card")).map((card) => {
      const art = card.querySelector(".levelup-art");
      return {
        powerup: card.getAttribute("data-powerup") ?? "",
        hasArt: art instanceof HTMLImageElement && !art.hidden,
      };
    });
  });

  expect(cards.length).toBe(3);
  for (const card of cards) {
    const evolution = card.powerup.startsWith("evo:");
    expect(card.hasArt).toBe(evolution);
  }
  expect(cards.some((card) => card.powerup.startsWith("evo:") && card.hasArt)).toBe(true);

  // Elegir la Evolucion devuelve la Run: el arte no puede haber dejado el nivel abierto.
  const beforePick = await readState(page);
  await page.locator("#levelup .levelup-card[data-powerup^='evo:']").click();
  await page.waitForFunction((level) => (window.__NEON_DRIFT__?.level ?? 0) > level, beforePick.level, {
    timeout: 5000,
  });
  await expect(page.locator("#levelup")).toBeHidden();

  expect(errors).toEqual([]);
});

/**
 * Degradacion: sin icono el slot no puede romperse. Se oculta el arte en el DOM y se
 * comprueba que la ranura sigue publicando el nombre del Arma como siempre.
 */
test("sin icono la ranura sigue mostrando el nombre del Arma", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));

  await startRun(page);

  const label = await page.evaluate(() => {
    const name = document.querySelector("#hud-slot-0 .hud-slot-name");
    return name?.textContent ?? "";
  });
  expect(label.length).toBeGreaterThan(0);

  // Ocultar el icono, como cuando `weaponArtUrl` devuelve null, no deja hueco ni texto roto.
  await page.evaluate(() => {
    const image = document.querySelector("#hud-slot-0 .hud-slot-art");
    if (image instanceof HTMLImageElement) image.hidden = true;
  });
  await expect(page.locator("#hud-slot-0 .hud-slot-name")).toBeVisible();
  expect(errors).toEqual([]);
});
