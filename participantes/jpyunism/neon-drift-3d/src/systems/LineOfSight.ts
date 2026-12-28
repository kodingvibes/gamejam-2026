/**
 * Cruce de un segmento contra los rectangulos de los Pilares en el plano XZ.
 *
 * Es la geometria que comparten dos cosas distintas: la Línea de Vision del Tirador
 * (pregunta si hay algo en el medio) y el frenado de proyectiles (pregunta donde).
 * Vive sola, sin saber de Pilares ni de balas, para que las dos la usen igual.
 */

/** Un punto del plano XZ. Un `Vec3` de Rapier encaja sin conversion. */
export interface SegmentPoint {
  x: number;
  z: number;
}

/**
 * Donde corta un Pilar el tramo, como fraccion 0..1, o null si esta libre.
 * Es la costura entre la geometria y los dos sistemas que la consultan.
 */
export type SegmentBlocker = (
  from: SegmentPoint,
  to: SegmentPoint,
  radius?: number,
) => number | null;

/** Rectangulo alineado a los ejes del plano XZ. `Pillar` encaja sin conversion. */
export interface BlockRect {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

/** Debajo de esto el segmento no tiene direccion y no vale la pena cruzarlo. */
const MIN_DIRECTION = 1e-9;

/**
 * Fraccion 0..1 del segmento A->B donde entra al rectangulo, o null si no lo toca.
 * Devuelve 0 cuando A ya esta adentro: el llamador decide que hacer con eso.
 * Es el metodo de slabs: se recorta el intervalo [0,1] eje por eje.
 */
export function segmentRectFraction(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rect: BlockRect,
): number | null {
  const dx = bx - ax;
  const dz = bz - az;
  const minX = rect.x - rect.halfX;
  const maxX = rect.x + rect.halfX;
  const minZ = rect.z - rect.halfZ;
  const maxZ = rect.z + rect.halfZ;
  let enter = 0;
  let exit = 1;

  // Eje X: paralelo o fuera de banda, o recorte del intervalo.
  if (Math.abs(dx) < MIN_DIRECTION) {
    if (ax < minX || ax > maxX) return null;
  } else {
    const first = (minX - ax) / dx;
    const second = (maxX - ax) / dx;
    enter = Math.max(enter, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
  }

  if (Math.abs(dz) < MIN_DIRECTION) {
    if (az < minZ || az > maxZ) return null;
  } else {
    const first = (minZ - az) / dz;
    const second = (maxZ - az) / dz;
    enter = Math.max(enter, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
  }

  if (enter > exit) return null;
  if (exit < 0 || enter > 1) return null;
  return Math.max(0, enter);
}

/**
 * Primer pilar que corta el segmento, como fraccion, o null si el camino esta libre.
 * `radius` engorda el rectangulo: es el radio del proyectil o del cuerpo que viaja.
 */
export function firstBlockedFraction(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rects: readonly BlockRect[],
  radius = 0,
): number | null {
  let best: number | null = null;
  for (const rect of rects) {
    const grown: BlockRect =
      radius === 0
        ? rect
        : { x: rect.x, z: rect.z, halfX: rect.halfX + radius, halfZ: rect.halfZ + radius };
    const hit = segmentRectFraction(ax, az, bx, bz, grown);
    if (hit === null) continue;
    if (best === null || hit < best) best = hit;
  }
  return best;
}

/** Verdadero si el tramo no lo corta ningun rectangulo. Es la Línea de Vision. */
export function clearPath(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rects: readonly BlockRect[],
  radius = 0,
): boolean {
  return firstBlockedFraction(ax, az, bx, bz, rects, radius) === null;
}
