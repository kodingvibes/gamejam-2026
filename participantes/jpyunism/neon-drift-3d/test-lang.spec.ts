/**
 * Fase 3 — sistema de idiomas. Dos casos: el switch de Ajustes (cambia en el acto y
 * sobrevive a la recarga) y el contrato del catalogo (traduce, interpola y devuelve la
 * clave cuando falta, sin lanzar).
 *
 * El idioma no se lee de un literal del DOM sino del estado propio: el gate tiene que
 * seguir midiendo despues de que la copia deje de estar escrita a mano en los componentes.
 */
import { test, expect } from "@playwright/test";
import { bootGame } from "./test-helpers";

/** Donde persiste el idioma: META.storageKey + ":lang". */
const STORAGE_KEY = "neon-drift-3d:meta:lang";

/**
 * El navegador del gate habla en-US de fabrica, y sin preferencia guardada el idioma sale
 * de navigator.language. Se fija espanol para poder medir el arranque y la persistencia;
 * que el caso de en-US arranque en EN es la misma regla, no otra.
 */
test.use({ locale: "es-AR" });

test("el switch de idioma cambia la copia en el acto y sobrevive a la recarga", async ({ page }) => {
  await bootGame(page);
  await expect(page.locator("#menu")).toBeVisible();

  await page.click("#menu-settings");
  await expect(page.locator("#settings")).toBeVisible();

  // Sin preferencia guardada arranca en espanol, y el documento lo declara.
  await expect(page.locator("#settings-lang-es")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#settings-lang-en")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");

  await page.click("#settings-lang-en");

  // Cambiar de idioma no pide recargar: el estado, la copia de la fila y el documento giran juntos.
  await expect(page.locator("#settings-lang-en")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#settings-lang-es")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".settings-lang-block .overlay-hint")).toContainText("without reloading");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // La preferencia es de la cuenta, no de la pestana.
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
  expect(stored).toBe("en");

  // Y sobrevive a un F5: se vuelve a abrir el juego y Ajustes sigue en EN.
  await bootGame(page);
  await page.click("#menu-settings");
  await expect(page.locator("#settings-lang-en")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#settings-lang-es")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("el catalogo traduce, interpola y devuelve la clave cuando falta", async ({ page }) => {
  await bootGame(page);

  // El modulo es el mismo que consume el Menu: se prueba el contrato, no una pantalla.
  const probe = await page.evaluate(async () => {
    const i18n = await import("/src/ui/i18n.ts");
    i18n.setLang("es");
    const es = i18n.t("menu.actions.start");
    const esCount = i18n.t("menu.focused", { index: 2, total: 5 });
    const missing = i18n.t("menu.clave.que.no.existe");
    i18n.setLang("en");
    const enCount = i18n.t("menu.equip", { slot: "Slot B" });
    return { es, esCount, missing, enCount, langs: i18n.LANGS.join(","), lang: i18n.getLang() };
  });

  expect(probe.lang).toBe("en");
  expect(probe.langs).toBe("es,en");
  expect(probe.es).toBe("Arrancar");
  expect(probe.esCount).toBe("Arma enfocada · 2 de 5");
  expect(probe.enCount).toBe("Equip to Slot B");
  // Sin clave no hay excepcion: se devuelve la clave y la Pantalla sigue en pie.
  expect(probe.missing).toBe("menu.clave.que.no.existe");
});
