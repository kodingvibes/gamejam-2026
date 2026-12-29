import { expect, test } from "@playwright/test";
import { BUDGET, EVOLUTIONS, WEAPONS, WEAPON_ORDER } from "./src/core/Constants";
import { budgetProblems, budgetReport, weaponPower } from "./src/weapons/dps";

/**
 * El Gate del balance: el presupuesto de las cinco Armas tiene que entrar en la banda que
 * fijo el ADR 0022, y la Armeria tiene que publicar esa cifra y no un DPS crudo.
 *
 * La metrica vive en `weapons/dps.ts` y se deriva del catalogo, asi que un retune que se
 * salga del presupuesto rompe aca, en el mismo commit que lo retuneo.
 */

test("las cinco Armas entran en la banda de poder", () => {
  expect(budgetProblems()).toEqual([]);
  for (const budget of budgetReport()) {
    expect(budget.single).toBeLessThanOrEqual(BUDGET.perTargetCeiling);
    expect(budget.groupPerTarget).toBeLessThanOrEqual(BUDGET.perTargetCeiling);
    expect(budget.distance).toBeLessThanOrEqual(BUDGET.perTargetCeiling);
  }
});

test("el abanico del catalogo queda entre 2x y 3x", () => {
  const budgets = budgetReport();
  const spread = (values: number[]) => Math.max(...values) / Math.min(...values);
  const single = spread(budgets.map((budget) => budget.single));
  const group = spread(budgets.map((budget) => budget.groupTotal));
  expect(single).toBeGreaterThanOrEqual(BUDGET.spreadMin);
  expect(single).toBeLessThanOrEqual(BUDGET.spreadMax);
  expect(group).toBeGreaterThanOrEqual(BUDGET.spreadMin);
  expect(group).toBeLessThanOrEqual(BUDGET.spreadMax);
});

test("cada Arma conserva su rol: gana un escenario y pierde otro", () => {
  const budgets = budgetReport();
  const byId = new Map(budgets.map((budget) => [budget.id, budget]));
  const column = (pick: (budget: ReturnType<typeof budgetReport>[number]) => number) =>
    budgets.map(pick);

  // Pulse gana el unico escenario que premia punteria fina: un Hostil cerca.
  expect(byId.get("pulse")!.single).toBe(Math.max(...column((budget) => budget.single)));
  // Plasma llega al borde del alcance sin pagar falloff, y ahi Pulse ya se abrio.
  expect(byId.get("plasma")!.distance).toBe(Math.max(...column((budget) => budget.distance)));
  expect(byId.get("plasma")!.distance).toBeGreaterThan(byId.get("pulse")!.distance);
  // Electric gana contra grupos y es el peor contra un solo Hostil.
  expect(byId.get("electric")!.groupTotal).toBe(Math.max(...column((budget) => budget.groupTotal)));
  expect(byId.get("electric")!.single).toBeLessThan(byId.get("plasma")!.single);
  // Grenade no gana en DPS sostenido: su rol es el estallido, el golpe mas duro.
  expect(Math.max(...WEAPON_ORDER.map((id) => WEAPONS[id].damage))).toBe(WEAPONS.grenade.damage);
  // Flame gana sosteniendo la zona sin apuntar, y su escenario flojo es la distancia.
  expect(byId.get("flame")!.groupTotal).toBeGreaterThan(byId.get("flame")!.distance);
});

test("ninguna Evolucion saca al Arma de su banda", () => {
  const budgets = new Map(budgetReport().map((budget) => [budget.id, budget]));
  for (const evolution of EVOLUTIONS) {
    const base = budgets.get(evolution.weapon)!;
    // El presupuesto se mide con la Evolucion puesta: sus multiplicadores entran al techo.
    const scaled =
      (base.single * (evolution.damageMul ?? 1)) / (evolution.cadenceMul ?? 1);
    expect(scaled, evolution.id).toBeLessThanOrEqual(BUDGET.perTargetCeiling);
  }
});

test("la metrica publica la misma cifra que pinta la Armeria", () => {
  expect(Math.round(weaponPower("plasma"))).toBe(60);
  expect(Math.round(weaponPower("pulse"))).toBe(118);
  expect(Math.round(weaponPower("electric"))).toBe(129);
  expect(Math.round(weaponPower("grenade"))).toBe(96);
  expect(Math.round(weaponPower("flame"))).toBe(81);
});

test("la Armeria muestra el poder de cada Arma, no un DPS crudo", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });

  const cards = page.locator(".weapon-stat--power");
  await expect(cards).toHaveCount(WEAPON_ORDER.length);
  // La tarjeta dice el total del escenario que el Arma gana, redondeado.
  await expect(cards.filter({ hasText: String(Math.round(weaponPower("pulse"))) })).toHaveCount(1);
});
