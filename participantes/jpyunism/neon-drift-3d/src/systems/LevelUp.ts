import { LEVELUP, RUNBUILD } from "../core/Constants";
import type { PowerUpId } from "../core/Constants";
import { computeRunBuild, type RunBuild } from "../core/RunBuild";

/** Una opcion del level-up tal como la pinta el overlay. */
export interface PowerUpOffer {
  id: PowerUpId;
  name: string;
  blurb: string;
}

/** Una Mejora del Run en curso, tal como la pinta el HUD. */
export interface ActiveBuff {
  id: string;
  name: string;
  remaining: number;
  duration: number;
  /** Rango actual si es una Mejora Permanente. */
  rank?: number;
  maxRank?: number;
}

/**
 * Progresion dentro del Run: catalogo de doce Mejoras Permanentes, oferta de tres y
 * rangos (ADR 0019).
 *
 * El sistema solo guarda rangos y publica el build calculado; Game aplica los numeros
 * por frame. Nada se muta ni se deshace a medias: subir un rango es recalcular.
 */
export class LevelUp {
  private readonly rng: () => number;
  /** Rangos comprados por Mejora en este Run. */
  private readonly ranks = new Map<PowerUpId, number>();

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  reset(): void {
    this.ranks.clear();
  }

  rankOf(id: PowerUpId): number {
    return this.ranks.get(id) ?? 0;
  }

  /** Build vigente: se recalcula desde los rangos, no se acumula. */
  get stats(): RunBuild {
    return computeRunBuild(this.ranks as ReadonlyMap<string, number>);
  }

  /** Tres opciones unicas entre las Mejoras que todavia tienen rango libre. */
  offer(): PowerUpOffer[] {
    const pool: PowerUpOffer[] = RUNBUILD.filter(
      (upgrade) => this.rankOf(upgrade.id) < upgrade.maxRank,
    ).map((upgrade) => ({ id: upgrade.id, name: upgrade.name, blurb: upgrade.blurb }));
    // Fisher-Yates completo: barato para doce items y no repite opciones.
    for (let index = pool.length - 1; index > 0; index--) {
      const swap = Math.floor(this.rng() * (index + 1));
      const current = pool[index];
      pool[index] = pool[swap];
      pool[swap] = current;
    }
    return pool.slice(0, Math.min(LEVELUP.choices, pool.length));
  }

  /** Sube un rango, sin pasar del tope de la Mejora. */
  pick(id: PowerUpId): void {
    const upgrade = RUNBUILD.find((entry) => entry.id === id);
    if (upgrade === undefined) return;
    this.ranks.set(id, Math.min(upgrade.maxRank, this.rankOf(id) + 1));
  }

  /**
   * Mejoras compradas, con su rango. El HUD pinta el rango como barra llena: es progreso
   * acumulado, no un reloj que se agota.
   */
  activeRanks(): ActiveBuff[] {
    const buffs: ActiveBuff[] = [];
    for (const upgrade of RUNBUILD) {
      const rank = this.rankOf(upgrade.id);
      if (rank <= 0) continue;
      buffs.push({
        id: upgrade.id,
        name: upgrade.name,
        remaining: rank,
        duration: upgrade.maxRank,
        rank,
        maxRank: upgrade.maxRank,
      });
    }
    // Las de rango mas alto primero: si no caben todas en el HUD, se ve lo que importa.
    buffs.sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || a.name.localeCompare(b.name));
    return buffs;
  }
}
