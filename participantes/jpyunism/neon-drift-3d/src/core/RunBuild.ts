import { RUNBUILD } from "./Constants";

/** Forma de una Mejora del catalogo: los efectos son opcionales y acumulativos. */
export interface UpgradeEffect {
  id: string;
  name: string;
  blurb: string;
  maxRank: number;
  damageMul?: number;
  cadenceMul?: number;
  speedMul?: number;
  shieldBonus?: number;
  regenMul?: number;
  magnetBonus?: number;
  creditsMul?: number;
  bounce?: number;
  pierce?: number;
  sideShots?: number;
  deathBlastRadius?: number;
  deathBlastDamage?: number;
  phaseWake?: number;
  swapShield?: number;
  swapDriftMul?: number;
  catalyst?: number;
}

/**
 * El catalogo visto como lista heterogenea: el `as const` de Constants conserva los ids
 * como literales, y aca se lee con todos los efectos opcionales disponibles.
 */
export const CATALOGUE: readonly UpgradeEffect[] = RUNBUILD;

/** Efecto acumulado de las Mejoras Permanentes de un Run. */
export interface RunBuild {
  damageMultiplier: number;
  cadenceMultiplier: number;
  speedMultiplier: number;
  shieldBonus: number;
  regenMultiplier: number;
  magnetBonus: number;
  creditsMultiplier: number;
  /** Rebotes extra por Proyectil. */
  bounces: number;
  /** Perforaciones extra por Proyectil. */
  pierces: number;
  /** Proyectiles laterales extra por disparo. */
  sideShots: number;
  /** Estallido al morir un Hostil, o null si no hay Mejora. */
  deathBlast: { radius: number; damage: number } | null;
  /** Nodos que deja la Esquiva. */
  phaseWake: number;
  /** Escudo que devuelve relevar el Arma. */
  swapShield: number;
  /** Multiplicador del cooldown de la Esquiva al relevar. */
  driftCooldownMultiplier: number;
  /** Rangos de Catalizador Elemental. */
  catalystRanks: number;
}

/** Techos del motor: mas alla de esto la estadistica se realimenta sola. */
export const RUNBUILD_FLOORS = {
  /** 0.3 del original: el enfriamiento nunca llega a cero. */
  cadence: 0.3,
  drift: 0.25,
} as const;

function neutralBuild(): RunBuild {
  return {
    damageMultiplier: 1,
    cadenceMultiplier: 1,
    speedMultiplier: 1,
    shieldBonus: 0,
    regenMultiplier: 1,
    magnetBonus: 0,
    creditsMultiplier: 1,
    bounces: 0,
    pierces: 0,
    sideShots: 0,
    deathBlast: null,
    phaseWake: 0,
    swapShield: 0,
    driftCooldownMultiplier: 1,
    catalystRanks: 0,
  };
}

/**
 * Recalcula el build entero desde los rangos. Nada se acumula por aplicacion: si un
 * rango sube, el numero sale otra vez de cero, asi ningun bono se aplica dos veces.
 */
export function computeRunBuild(ranks: ReadonlyMap<string, number>): RunBuild {
  const build = neutralBuild();
  for (const upgrade of CATALOGUE) {
    const rank = ranks.get(upgrade.id) ?? 0;
    if (rank <= 0) continue;
    if (upgrade.damageMul !== undefined) build.damageMultiplier *= Math.pow(upgrade.damageMul, rank);
    if (upgrade.cadenceMul !== undefined) build.cadenceMultiplier *= Math.pow(upgrade.cadenceMul, rank);
    if (upgrade.speedMul !== undefined) build.speedMultiplier *= Math.pow(upgrade.speedMul, rank);
    if (upgrade.shieldBonus !== undefined) build.shieldBonus += upgrade.shieldBonus * rank;
    if (upgrade.regenMul !== undefined) build.regenMultiplier *= Math.pow(upgrade.regenMul, rank);
    if (upgrade.magnetBonus !== undefined) build.magnetBonus += upgrade.magnetBonus * rank;
    if (upgrade.creditsMul !== undefined) build.creditsMultiplier *= Math.pow(upgrade.creditsMul, rank);
    if (upgrade.bounce !== undefined) build.bounces += upgrade.bounce * rank;
    if (upgrade.pierce !== undefined) build.pierces += upgrade.pierce * rank;
    if (upgrade.sideShots !== undefined) build.sideShots += upgrade.sideShots * rank;
    if (upgrade.deathBlastRadius !== undefined) {
      build.deathBlast = {
        radius: upgrade.deathBlastRadius,
        damage: upgrade.deathBlastDamage ?? 0,
      };
    }
    if (upgrade.phaseWake !== undefined) build.phaseWake += upgrade.phaseWake * rank;
    if (upgrade.swapShield !== undefined) build.swapShield += upgrade.swapShield * rank;
    if (upgrade.swapDriftMul !== undefined) {
      build.driftCooldownMultiplier *= Math.pow(upgrade.swapDriftMul, rank);
    }
    if (upgrade.catalyst !== undefined) build.catalystRanks += upgrade.catalyst * rank;
  }
  build.cadenceMultiplier = Math.max(RUNBUILD_FLOORS.cadence, build.cadenceMultiplier);
  build.driftCooldownMultiplier = Math.max(RUNBUILD_FLOORS.drift, build.driftCooldownMultiplier);
  return build;
}
