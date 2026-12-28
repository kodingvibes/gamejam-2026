import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import { ARENA, ENEMY, GAME } from "../core/Constants";
import type { SegmentBlocker } from "./LineOfSight";
import type { Physics, Vec3 } from "./Physics";

/** Tuning de presentacion y de deteccion de los proyectiles enemigos. */
export const ENEMY_PROJECTILE_LOOK = {
  widthSegments: 8,
  heightSegments: 6,
  /** Margen del chequeo de impacto, para no perder un roce por redondeo. */
  hitEpsilon: 0.01,
} as const;

interface LiveShot {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  colliderHandle: number;
  direction: THREE.Vector3;
  traveled: number;
  damage: number;
}

/**
 * Proyectiles enemigos: esferas que viajan en linea recta, se apagan al tocar el borde
 * de la Arena o al recorrer projectileRange metros, y le pegan al Jugador por barrido.
 * El alcance es por distancia recorrida, no por tiempo, igual que en el original.
 */
export class EnemyProjectiles {
  private readonly live: LiveShot[] = [];
  private readonly handles = new Set<number>();
  private readonly geometry: THREE.SphereGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private blocker: SegmentBlocker = () => null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
  ) {
    this.geometry = new THREE.SphereGeometry(
      ENEMY.shooter.projectileRadius,
      ENEMY_PROJECTILE_LOOK.widthSegments,
      ENEMY_PROJECTILE_LOOK.heightSegments,
    );
    this.material = new THREE.MeshBasicMaterial({ color: ENEMY.shooter.accent });
  }

  get count(): number {
    return this.live.length;
  }

  /** Quien dice donde termina el tramo cuando hay un Pilar en el medio. */
  setBlockerTest(blocker: SegmentBlocker): void {
    this.blocker = blocker;
  }

  spawn(from: THREE.Vector3, direction: THREE.Vector3, damage: number): void {
    if (this.live.length >= GAME.maxEnemyProjectiles) return;
    const heading = new THREE.Vector3(direction.x, 0, direction.z);
    if (heading.lengthSq() < 1e-8) return;
    heading.normalize();

    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.position.set(from.x, ENEMY.shooter.projectileRadius, from.z);
    this.scene.add(mesh);

    const body = this.physics.createKinematicBall(
      ENEMY.shooter.projectileRadius,
      from.x,
      from.z,
    );
    const handle = this.physics.colliderOf(body).handle;
    this.handles.add(handle);
    this.live.push({ mesh, body, colliderHandle: handle, direction: heading, traveled: 0, damage });
  }

  /** Mueve, barre contra el Jugador y devuelve el dano total que le pego este frame. */
  update(dt: number, player: THREE.Vector3, playerRadius: number): number {
    let total = 0;
    for (let index = this.live.length - 1; index >= 0; index -= 1) {
      const shot = this.live[index];
      const travel = ENEMY.shooter.projectileSpeed * dt;
      const from: Vec3 = {
        x: shot.mesh.position.x,
        y: ENEMY.shooter.projectileRadius,
        z: shot.mesh.position.z,
      };
      const to: Vec3 = {
        x: from.x + shot.direction.x * travel,
        y: from.y,
        z: from.z + shot.direction.z * travel,
      };

      // La cobertura vale para los dos bandos: el disparo muere en el pilar y el
      // tramo se recorta, asi que el Jugador detras del pilar no recibe nada.
      const blocked = this.blocker(from, to, ENEMY.shooter.projectileRadius);
      if (blocked !== null) {
        to.x = from.x + (to.x - from.x) * blocked;
        to.z = from.z + (to.z - from.z) * blocked;
      }

      if (this.sweepsPlayer(from, to, player, playerRadius)) {
        total += shot.damage;
        this.despawn(index);
        continue;
      }
      if (blocked !== null) {
        this.despawn(index);
        continue;
      }

      shot.traveled += travel;
      shot.mesh.position.set(to.x, to.y, to.z);
      this.physics.move(shot.body, to.x, to.y, to.z);

      const limitX = ARENA.width / 2 - ENEMY.shooter.projectileRadius;
      const limitZ = ARENA.depth / 2 - ENEMY.shooter.projectileRadius;
      const outOfArena = Math.abs(to.x) > limitX || Math.abs(to.z) > limitZ;
      if (outOfArena || shot.traveled >= ENEMY.shooter.projectileRange) this.despawn(index);
    }
    return total;
  }

  clear(): void {
    for (let index = this.live.length - 1; index >= 0; index -= 1) this.despawn(index);
  }

  /**
   * Barrido del tramo from-to contra el Jugador. El filtro excluye siempre a los
   * proyectiles enemigos vivos: sin el, el barrido se encuentra a si mismo (o a un
   * companero) y el disparo muere al nacer. Como aca solo llega la posicion del
   * Jugador y no su collider, el impacto se confirma comparando el centro del
   * collider tocado con la posicion del Jugador.
   */
  private sweepsPlayer(
    from: Vec3,
    to: Vec3,
    player: THREE.Vector3,
    playerRadius: number,
  ): boolean {
    const hitHandle = this.physics.castBall(
      from,
      to,
      ENEMY.shooter.projectileRadius,
      (collider) => !this.handles.has(collider.handle),
    );
    if (hitHandle === null) return false;
    const collider = this.physics.world.getCollider(hitHandle);
    if (!collider) return false;
    const center = collider.translation();
    const reach =
      playerRadius + ENEMY.shooter.projectileRadius + ENEMY_PROJECTILE_LOOK.hitEpsilon;
    return Math.hypot(center.x - player.x, center.z - player.z) <= reach;
  }

  private despawn(index: number): void {
    const shot = this.live[index];
    this.scene.remove(shot.mesh);
    this.physics.remove(shot.body);
    this.handles.delete(shot.colliderHandle);
    this.live.splice(index, 1);
  }
}
