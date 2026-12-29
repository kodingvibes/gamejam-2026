import { AREA } from './Constants';

/**
 * Forma del area: 0 en el epicentro y 1 en el borde. Curva suave y no lineal, para que el
 * borde no pague lo mismo que el centro sin volverse un escalon. Es geometria pura, como
 * Elemental: no sabe de Hostiles ni de escena.
 */
export function areaEdge(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * Cuanto de su dano conserva un golpe de area a distance del epicentro, con la forma
 * midiendo edge. En el centro pega integro y en el borde deja AREA.falloffFloor.
 * Sin esto el area es un interruptor: el borde vale lo mismo que el centro y el dano de
 * area escala lineal con la cantidad de Hostiles.
 */
export function areaFalloff(distance: number, edge: number): number {
  if (edge <= 0) return 1;
  return 1 - (1 - AREA.falloffFloor) * areaEdge(distance / edge);
}
