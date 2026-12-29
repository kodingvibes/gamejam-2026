import { areaFalloff } from "../core/AreaDamage";
import { BUDGET, ELEMENTAL, ENEMY, WEAPONS, WEAPON_ORDER } from "../core/Constants";
import type { WeaponId } from "../core/Constants";

/**
 * Presupuesto de poder de cada Arma, medido por Hostil golpeado.
 *
 * Existe porque el DPS nominal (dano por perdigones dividido cadencia) no puede describir el
 * combate: ignora el falloff del area, la Cobertura, cuantos Hostiles entran en la forma y el
 * estado que el Arma misma aplica. Aca vive el modelo del ADR 0022, derivado del catalogo: si
 * se retunea un Arma, esto se entera solo, y el Gate avisa si se sale de la banda.
 */

/** Distancia del escenario de un solo Hostil. */
const SINGLE_DISTANCE = 4;
/** Profundidad de los tres Hostiles del cono, como fraccion de su alcance. */
const CONE_DEPTHS = [0.32, 0.48, 0.64];
/** Radio de los tres Hostiles de una forma radial, como fraccion de su borde. */
const RADIAL_SLICES = [0, 0.5, 1];
/** Hostiles que entran en el escenario de grupo. */
const GROUP_SIZE = 3;

const mean = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0) / values.length;

/** Perdigones que salen juntos en un disparo. */
function pelletsOf(id: WeaponId): number {
  const spec = WEAPONS[id];
  return "pellets" in spec ? spec.pellets : 1;
}

/** Dano por segundo de la Quemadura que enciende un golpe de `damage`. */
function burnDps(damage: number, share: number): number {
  return (damage * share) / ELEMENTAL.burnTickInterval;
}

function burnShareOf(id: WeaponId): number {
  const spec = WEAPONS[id];
  return "burnShare" in spec ? spec.burnShare : ELEMENTAL.burnShare;
}

/**
 * Perdigones que aciertan al MISMO Hostil a `distance`. El abanico se abre con la distancia:
 * entran todos mientras la perla mas externa siga dentro de la silueta, y despues queda la
 * central. Es lo que hace que Pulse gane de cerca y pierda de lejos.
 */
function pelletsOnTarget(id: WeaponId, distance: number): number {
  const spec = WEAPONS[id];
  if (!("pellets" in spec)) return 1;
  if (distance > spec.range) return 0;
  const target = ENEMY.chaser.radius + spec.radius;
  const outer = Math.tan(spec.spread * ((spec.pellets - 1) / 2)) * distance;
  return outer <= target ? spec.pellets : 1;
}

/** Cifras de un Arma en los tres escenarios del presupuesto. */
export interface WeaponBudget {
  id: WeaponId;
  name: string;
  /** Un solo Hostil a 4 m. */
  single: number;
  /** Tres Hostiles: lo que recibe cada uno y lo que sale en total. */
  groupPerTarget: number;
  groupTotal: number;
  /** Un Hostil en el borde del alcance del Arma. */
  distance: number;
  /** El escenario que el Arma GANA: su total mas alto. Es la cifra que publica la Armeria. */
  power: number;
  /** El escenario que pierde: su total mas bajo. */
  weakest: number;
}

/** Presupuesto de un Arma, derivado del catalogo. */
export function weaponBudget(id: WeaponId): WeaponBudget {
  const spec = WEAPONS[id];
  const nominal = (spec.damage * pelletsOf(id)) / spec.cooldown;
  // `groupTargets` es cuantos Hostiles puede tocar la forma: un arma de un solo blanco
  // cobra lo mismo parada frente a tres, y sin esto su total se triplicaba solo.
  const done = (
    single: number,
    groupPerTarget: number,
    distance: number,
    groupTargets: number,
  ): WeaponBudget => {
    const groupTotal = groupPerTarget * groupTargets;
    return {
      id,
      name: spec.name,
      single,
      groupPerTarget,
      groupTotal,
      distance,
      power: Math.max(single, groupTotal, distance),
      weakest: Math.min(single, groupTotal, distance),
    };
  };

  // Cono: el epicentro es el Jugador y el borde es el alcance, asi que apuntar lejos castiga.
  if ("halfAngle" in spec) {
    const shock = ELEMENTAL.shockVulnerability;
    const at = (depth: number): number =>
      (spec.damage * areaFalloff(spec.range * depth, spec.range) * shock) / spec.cooldown;
    return done(at(SINGLE_DISTANCE / spec.range), mean(CONE_DEPTHS.map(at)), at(1), GROUP_SIZE);
  }
  // Explosion: el epicentro es el Hostil alcanzado, no el Jugador.
  if ("blastRadius" in spec) {
    const at = (slice: number): number =>
      (spec.damage * areaFalloff(spec.blastRadius * slice, spec.blastRadius)) / spec.cooldown;
    return done(nominal, mean(RADIAL_SLICES.map(at)), nominal, GROUP_SIZE);
  }
  // Zona de fuego: el golpe directo es de uno y el piso ardiente cobra a todos los que quedan.
  if ("zoneRadius" in spec) {
    const fire = (slice: number): number =>
      areaFalloff(spec.zoneRadius * slice, spec.zoneRadius) *
      (spec.zoneTickDamage / spec.zoneTickInterval + burnDps(spec.damage, burnShareOf(id)));
    const direct = spec.damage / spec.cooldown;
    const groupPerTarget = (direct + GROUP_SIZE * mean(RADIAL_SLICES.map(fire))) / GROUP_SIZE;
    return done(direct + fire(0), groupPerTarget, fire(0), GROUP_SIZE);
  }
  // Abanico: las perlas se reparten cuando hay varios Hostiles, el total no crece con N.
  if ("pellets" in spec) {
    const at = (distance: number): number =>
      (spec.damage * pelletsOnTarget(id, distance)) / spec.cooldown;
    return done(at(SINGLE_DISTANCE), nominal / GROUP_SIZE, at(spec.range), GROUP_SIZE);
  }
  return done(nominal, nominal, nominal, 1);
}

/** La cifra que el Arma publica: su total en el escenario que gana. */
export function weaponPower(id: WeaponId): number {
  return weaponBudget(id).power;
}

/** Cifra redondeada de la tarjeta: el jugador lee un numero, no los decimales de la formula. */
export function weaponPowerLabel(id: WeaponId): string {
  return String(Math.round(weaponPower(id)));
}

/** DPS nominal del catalogo: dano por disparo dividido cadencia. No es el presupuesto. */
export function weaponDps(id: WeaponId): number {
  return (WEAPONS[id].damage * pelletsOf(id)) / WEAPONS[id].cooldown;
}

/** El abanico entre la mejor y la peor cifra de un mismo escenario. */
function spreadOf(values: readonly number[]): number {
  return Math.max(...values) / Math.min(...values);
}

/** El presupuesto de las cinco Armas, en el orden del catalogo. */
export function budgetReport(): WeaponBudget[] {
  return WEAPON_ORDER.map(weaponBudget);
}

/** Lo que el Gate exige del catalogo, en palabras: vacio quiere decir que esta en banda. */
export function budgetProblems(): string[] {
  const budgets = budgetReport();
  const problems: string[] = [];
  for (const budget of budgets) {
    for (const [scenario, value] of [
      ["un Hostil", budget.single],
      ["grupo por Hostil", budget.groupPerTarget],
      ["distancia", budget.distance],
    ] as const) {
      if (value > BUDGET.perTargetCeiling) {
        problems.push(
          budget.name + " pega " + value.toFixed(1) + " por Hostil en " + scenario +
            ": el techo es " + BUDGET.perTargetCeiling,
        );
      }
    }
  }
  const single = spreadOf(budgets.map((budget) => budget.single));
  if (single < BUDGET.spreadMin || single > BUDGET.spreadMax) {
    problems.push(
      "el abanico de un Hostil es " + single.toFixed(2) + "x: la banda pide " +
        BUDGET.spreadMin + "x a " + BUDGET.spreadMax + "x",
    );
  }
  const group = spreadOf(budgets.map((budget) => budget.groupTotal));
  if (group < BUDGET.spreadMin || group > BUDGET.spreadMax) {
    problems.push(
      "el abanico de totales contra tres es " + group.toFixed(2) + "x: la banda pide " +
        BUDGET.spreadMin + "x a " + BUDGET.spreadMax + "x",
    );
  }
  return problems;
}
