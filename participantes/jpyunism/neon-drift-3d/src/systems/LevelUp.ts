import { LEVELUP, POWERUPS, POWERUP_TUNING } from "../core/Constants";
import type { PowerUpId } from "../core/Constants";

/** Una opcion del level-up tal como la pinta el overlay. */
export interface PowerUpOffer {
  id: PowerUpId;
  name: string;
  blurb: string;
}

/** Una mejora temporizada en curso, tal como la pinta el HUD. */
export interface ActiveBuff {
  id: PowerUpId;
  name: string;
  /** Segundos que le quedan. */
  remaining: number;
  /** Segundos que duraba al tomarla: la barra se escala contra esto. */
  duration: number;
}

/** Multiplicador sin mejora activa. */
const NEUTRAL = 1;
/** Escudo extra sin Shield Surge. */
const NO_BONUS = 0;

/**
 * Progresion dentro del Run: catalogo de 9 power-ups, oferta de 3 y relojes.
 *
 * El original aplicaba cada efecto mutando al Jugador y a las armas y lo
 * deshacia al expirar; aca el sistema solo publica multiplicadores y Game los
 * aplica por frame, asi que expirar es olvidar un id y nada queda deshecho a
 * medias. Triple Shot aca si tiene efecto (el original lo activaba y nadie lo
 * leia): Game consulta has("triple-shot").
 *
 * Los ids sin entrada en POWERUP_TUNING.tempDurations duran todo el Run
 * (Bouncing Rounds), igual que en el original.
 */
export class LevelUp {
  private readonly rng: () => number;
  /** Segundos que le quedan a cada mejora temporizada. */
  private readonly timers = new Map<PowerUpId, number>();
  /** Mejoras que duran todo el Run. */
  private readonly permanent = new Set<PowerUpId>();

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  reset(): void {
    this.timers.clear();
    this.permanent.clear();
  }

  /** Tres opciones unicas al azar del catalogo POWERUPS. */
  offer(): PowerUpOffer[] {
    const pool: PowerUpOffer[] = POWERUPS.map((powerup) => ({
      id: powerup.id,
      name: powerup.name,
      blurb: powerup.blurb,
    }));
    // Fisher-Yates completo: barato para 9 items y no repite opciones.
    for (let index = pool.length - 1; index > 0; index--) {
      const swap = Math.floor(this.rng() * (index + 1));
      const current = pool[index];
      pool[index] = pool[swap];
      pool[swap] = current;
    }
    return pool.slice(0, Math.min(LEVELUP.choices, pool.length));
  }

  /** Activa la mejora elegida: permanente o con temporizador segun el tuning. */
  pick(id: PowerUpId): void {
    const duration: number | undefined = POWERUP_TUNING.tempDurations[id];
    if (duration === undefined) {
      this.permanent.add(id);
      this.timers.delete(id);
      return;
    }
    // Volver a elegir la misma mejora refresca el reloj: no se apila.
    this.permanent.delete(id);
    this.timers.set(id, duration);
  }

  /** Segundos: devuelve los ids que expiraron en este frame. */
  update(dt: number): PowerUpId[] {
    if (this.timers.size === 0) return [];
    const expired: PowerUpId[] = [];
    for (const [id, remaining] of this.timers) {
      const left = remaining - dt;
      if (left > 0) {
        this.timers.set(id, left);
        continue;
      }
      this.timers.delete(id);
      expired.push(id);
    }
    return expired;
  }

  /**
   * Mejoras con reloj corriendo, de la que mas dura a la que menos. Es lo que el HUD
   * muestra como ficha con barra: sin esto, que el dano se apague parece un bug.
   */
  activeTimed(): ActiveBuff[] {
    const buffs: ActiveBuff[] = [];
    for (const [id, remaining] of this.timers) {
      const duration = POWERUP_TUNING.tempDurations[id];
      if (duration === undefined) continue;
      const entry = POWERUPS.find((powerup) => powerup.id === id);
      buffs.push({ id, name: entry?.name ?? id, remaining, duration });
    }
    buffs.sort((a, b) => b.remaining - a.remaining);
    return buffs;
  }

  has(id: PowerUpId): boolean {
    return this.timers.has(id) || this.permanent.has(id);
  }

  get speedMultiplier(): number {
    return this.has("speed-boost") ? POWERUP_TUNING.speedMultiplier : NEUTRAL;
  }

  get damageMultiplier(): number {
    return this.has("damage-boost") ? POWERUP_TUNING.damageMultiplier : NEUTRAL;
  }

  /** Menor que 1 dispara mas seguido, igual que el cooldown del original. */
  get cadenceMultiplier(): number {
    return this.has("cadence-boost") ? POWERUP_TUNING.cadenceMultiplier : NEUTRAL;
  }

  get shieldBonus(): number {
    return this.has("shield-boost") ? POWERUP_TUNING.shieldBonus : NO_BONUS;
  }
}
