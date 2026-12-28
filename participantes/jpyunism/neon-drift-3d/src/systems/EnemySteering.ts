import { STEERING } from "../core/Constants";
import type { EnemyKind } from "../core/Constants";

/** Lo minimo que la separacion necesita de un Enemigo: no conoce los arquetipos. */
export interface SteerActor {
  readonly position: { x: number; z: number };
  readonly radius: number;
  readonly kind: EnemyKind;
  readonly dead: boolean;
}

/**
 * Espacio que cada arquetipo guarda respecto de sus pares. El Tanque es un ariete y
 * tolera el amontonamiento; el Tirador vive lejos de la melee, asi que pide mas aire.
 * Sale de STEERING para que el tuning siga viviendo en Constants.
 */
const SPACING: Record<EnemyKind, number> = {
  chaser: STEERING.chaserSpacing,
  shooter: STEERING.shooterSpacing,
  tank: STEERING.tankSpacing,
};

/** El normal de dos posiciones casi iguales sale de aca, no de un azar. */
const FALLBACK_ANGLE = 0.9;

/**
 * Empuja a los Enemigos para que no colapsen en un mismo punto.
 *
 * Corre antes de que cada arquetipo decida su movimiento, y solo mueve la posicion:
 * el cuerpo kinematico y los pilares los resuelve `Enemy.advance`, que se llama
 * despues. Dos cuerpos a media distancia objetivo se apartan la mitad del solape
 * cada uno, y el desplazamiento por frame tiene techo para que un cerco no se
 * autoexpulse de la Arena.
 */
export function separateEnemies(enemies: readonly SteerActor[], dt: number): void {
  if (enemies.length < 2 || dt <= 0) return;
  const budget = STEERING.maxPushSpeed * dt;
  for (let a = 0; a < enemies.length; a += 1) {
    const first = enemies[a];
    if (first.dead) continue;
    for (let b = a + 1; b < enemies.length; b += 1) {
      const second = enemies[b];
      if (second.dead) continue;
      const target = (SPACING[first.kind] + SPACING[second.kind]) / 2;
      const dx = second.position.x - first.position.x;
      const dz = second.position.z - first.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= target) continue;
      if (distance < 1e-5) {
        // Pegados exactos: se los abre con una direccion fija para no sortear por frame.
        const push = Math.min(target / 2, budget);
        first.position.x -= Math.cos(FALLBACK_ANGLE) * push;
        first.position.z -= Math.sin(FALLBACK_ANGLE) * push;
        second.position.x += Math.cos(FALLBACK_ANGLE) * push;
        second.position.z += Math.sin(FALLBACK_ANGLE) * push;
        continue;
      }
      const overlap = target - distance;
      const push = Math.min(overlap / 2, budget);
      const nx = dx / distance;
      const nz = dz / distance;
      first.position.x -= nx * push;
      first.position.z -= nz * push;
      second.position.x += nx * push;
      second.position.z += nz * push;
    }
  }
}
