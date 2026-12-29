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
  /** Dano por tick de la Quemadura encendida: lo fija el golpe que la aplico. */
  burnTick: number;
  /** Instante en que se apaga Electrificado. */
  shockUntil: number;
}

/** Estado limpio: nada encendido. */
export function createElementalState(): ElementalState {
  return { burnUntil: 0, burnNextTick: 0, burnTick: 0, shockUntil: 0 };
}

/**
 * Aplica el estado. Volver a aplicarlo lo refresca en vez de apilarlo: dos llamas no
 * duplican el dano por tick, solo estiran la Quemadura. Mismo criterio para el shock.
 *
 * El tick lo declara el golpe que enciende la Quemadura (proporcional al dano del Arma),
 * asi que un arma mejorada quema mas. Un golpe mas debil no baja el tick de una Quemadura
 * ya encendida: el charco de fuego no apaga la llama del impacto directo.
 */
export function applyElement(
  state: ElementalState,
  kind: ElementKind,
  now: number,
  tickDamage: number = ELEMENTAL.burnTickDamage,
): void {
  if (kind === "burn") {
    const burning = isBurning(state, now);
    if (!burning) state.burnNextTick = now + ELEMENTAL.burnTickInterval;
    state.burnTick = Math.max(burning ? state.burnTick : 0, tickDamage);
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
    damage += state.burnTick > 0 ? state.burnTick : ELEMENTAL.burnTickDamage;
    state.burnNextTick += ELEMENTAL.burnTickInterval;
  }
  return damage;
}
