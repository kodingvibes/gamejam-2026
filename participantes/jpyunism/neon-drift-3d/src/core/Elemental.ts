import { ELEMENTAL } from "./Constants";
import type { ElementKind } from "./Constants";

/**
 * Estado elemental de un Hostil, en segundos absolutos de la Run.
 *
 * Es estado puro: no sabe de escena ni de dano. Quien lo consulta decide que hacer con
 * el resultado; asi el mismo objeto sirve para el tick de Quemadura, la vulnerabilidad de
 * Electrificado y las detonaciones que dispara Game.
 */
export interface ElementalState {
  /** Instante en que se apaga la Quemadura. */
  burnUntil: number;
  /** Instante del proximo tick de Quemadura. */
  burnNextTick: number;
  /** Instante en que se apaga Electrificado. */
  shockUntil: number;
}

/** Estado limpio: nada encendido. */
export function createElementalState(): ElementalState {
  return { burnUntil: 0, burnNextTick: 0, shockUntil: 0 };
}

/**
 * Aplica el estado. Volver a aplicarlo lo refresca en vez de apilarlo: dos llamas no
 * duplican el dano por tick, solo estiran la Quemadura. Mismo criterio para el shock.
 */
export function applyElement(state: ElementalState, kind: ElementKind, now: number): void {
  if (kind === "burn") {
    if (!isBurning(state, now)) state.burnNextTick = now + ELEMENTAL.burnTickInterval;
    state.burnUntil = now + ELEMENTAL.burnDuration;
    return;
  }
  state.shockUntil = now + ELEMENTAL.shockDuration;
}

export function isBurning(state: ElementalState, now: number): boolean {
  return now < state.burnUntil;
}

export function isShocked(state: ElementalState, now: number): boolean {
  return now < state.shockUntil;
}

/**
 * Avanza el reloj de la Quemadura y devuelve el dano que hay que aplicar en este frame.
 * Puede devolver mas de un tick si el frame fue largo; nunca mas que los que caben en la
 * ventana, para que un tiron no se convierta en una rafaga.
 */
export function tickElement(state: ElementalState, now: number): number {
  if (!isBurning(state, now)) {
    if (state.burnUntil !== 0) {
      state.burnUntil = 0;
      state.burnNextTick = 0;
    }
    return 0;
  }
  let damage = 0;
  while (now >= state.burnNextTick && state.burnNextTick <= state.burnUntil) {
    damage += ELEMENTAL.burnTickDamage;
    state.burnNextTick += ELEMENTAL.burnTickInterval;
  }
  return damage;
}
