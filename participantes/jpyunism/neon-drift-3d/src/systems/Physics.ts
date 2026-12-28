import RAPIER from "@dimforge/rapier3d-compat";
import { ARENA } from "../core/Constants";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Rapier sostiene los cuerpos y resuelve la deteccion; la autoridad del
 * movimiento sigue siendo del juego (todos los cuerpos son kinematic).
 */
export class Physics {
  readonly world: RAPIER.World;
  private readonly arenaWalls: RAPIER.Collider[] = [];

  private constructor(world: RAPIER.World) {
    this.world = world;
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const physics = new Physics(world);
    physics.buildArena();
    return physics;
  }

  private buildArena(): void {
    const halfW = ARENA.width / 2;
    const halfD = ARENA.depth / 2;
    const halfT = ARENA.wallThickness / 2;
    const halfH = ARENA.wallHeight / 2;
    const specs: Array<[number, number, number, number, number]> = [
      [0, halfH, -halfD - halfT, halfW + ARENA.wallThickness, halfH],
      [0, halfH, halfD + halfT, halfW + ARENA.wallThickness, halfH],
      [-halfW - halfT, halfH, 0, halfH, halfD + ARENA.wallThickness],
      [halfW + halfT, halfH, 0, halfH, halfD + ARENA.wallThickness],
    ];
    for (const [x, y, z, hx, hz] of specs) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z),
      );
      const desc = RAPIER.ColliderDesc.cuboid(hx, halfH, hz);
      this.arenaWalls.push(this.world.createCollider(desc, body));
    }
  }

  /**
   * Cuerpo kinematico sensor: la posicion la decide la logica y Rapier solo reporta
   * intersecciones. Dos kinematicos solidos no generan pares por defecto, asi que
   * todo lo que se mueve con la logica es sensor.
   */
  createKinematicBall(radius: number, x: number, z: number): RAPIER.RigidBody {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, radius, z),
    );
    const collider = RAPIER.ColliderDesc.ball(radius)
      .setSensor(true)
      .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    this.world.createCollider(collider, body);
    return body;
  }

  move(body: RAPIER.RigidBody, x: number, y: number, z: number): void {
    body.setNextKinematicTranslation({ x, y, z });
  }

  colliderOf(body: RAPIER.RigidBody): RAPIER.Collider {
    return body.collider(0);
  }

  /**
   * Barre una bola del punto A al B y devuelve el primer collider que toca.
   * Es lo que evita que un proyectil rapido atraviese a un Chaser entre frames.
   * El filtro es obligatorio en la practica: sin el, el barrido trova el propio
   * collider del proyectil (o el de otro) y el disparo muere al nacer.
   */
  castBall(
    from: Vec3,
    to: Vec3,
    radius: number,
    filter?: (collider: RAPIER.Collider) => boolean,
  ): number | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 1e-5) return null;
    const shape = new RAPIER.Ball(radius);
    const hit = this.world.castShape(
      { x: from.x, y: from.y, z: from.z },
      { w: 1, x: 0, y: 0, z: 0 },
      { x: dx / distance, y: dy / distance, z: dz / distance },
      shape,
      0,
      distance,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      filter,
    );
    return hit ? hit.collider.handle : null;
  }

  /** Verdadero si los dos cuerpos se estan tocando este frame. */
  touching(a: RAPIER.RigidBody, b: RAPIER.RigidBody): boolean {
    return this.world.intersectionPair(this.colliderOf(a), this.colliderOf(b));
  }

  /** Devuelve las colisiones de un cuerpo sensor. */
  overlappers(body: RAPIER.RigidBody): RAPIER.Collider[] {
    const hits: RAPIER.Collider[] = [];
    this.world.intersectionPairsWith(this.colliderOf(body), (other) => {
      hits.push(other);
    });
    return hits;
  }

  step(): void {
    this.world.step();
  }

  remove(body: RAPIER.RigidBody): void {
    this.world.removeRigidBody(body);
  }

  wallCount(): number {
    return this.arenaWalls.length;
  }
}
