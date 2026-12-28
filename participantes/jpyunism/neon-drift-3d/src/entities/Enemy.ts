import type * as THREE from "three";
import type { Physics } from "../systems/Physics";
import type { EnemyKind } from "../core/Constants";
import { Enemy } from "./EnemyBase";
import { Chaser } from "./Chaser";
import { Shooter } from "./Shooter";
import { Tank } from "./Tank";

// La base vive en EnemyBase y se reexporta desde aca: si este modulo fuera tambien el
// que la declara, importar los arquetipos (que la extienden) cerraria un ciclo y la
// clase llegaria sin inicializar a Chaser/Shooter/Tank.
export { Enemy, ENEMY_FX } from "./EnemyBase";
export type { EnemyStepContext } from "./EnemyBase";

/**
 * Crea el arquetipo pedido. statScale es el escalado por oleada y multiplica vida y
 * dano; la vida arranca llena.
 */
export function createEnemy(
  kind: EnemyKind,
  scene: THREE.Scene,
  physics: Physics,
  x: number,
  z: number,
  statScale = 1,
): Enemy {
  switch (kind) {
    case "chaser":
      return new Chaser(scene, physics, x, z, statScale);
    case "shooter":
      return new Shooter(scene, physics, x, z, statScale);
    case "tank":
      return new Tank(scene, physics, x, z, statScale);
    default: {
      const unknown: never = kind;
      throw new Error(`Arquetipo de enemigo desconocido: ${String(unknown)}`);
    }
  }
}
