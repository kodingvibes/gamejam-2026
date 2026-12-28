/**
 * Proyectiles del arsenal: cuerpos kinematicos sensores, resueltos por barrido.
 *
 * Reglas que se respetan aca:
 * - El alcance se mide por distancia recorrida desde el origen, no por lifetime.
 * - El barrido de cada frame lleva SIEMPRE el set de handles ignorados (todos los
 *   proyectiles vivos y, si perfora, los enemigos ya golpeados): sin filtro el
 *   barrido encuentra el collider del propio proyectil y el disparo muere al nacer.
 * - Los proyectiles no chocan con pilares ni muros: solo se comparan contra el
 *   barrido que provee Game, que ya filtra a los enemigos.
 * - Los Pilares si los detienen: el tramo se recorta al punto de impacto antes del
 *   barrido, asi que lo que hay detras del pilar no existe para ese disparo. Los
 *   muros exteriores siguen siendo del rebote, no del bloqueo.
 * - El dano no se aplica aca: se acumula en BulletHit y lo resuelve Game.
 */
import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import { ARENA, GAME } from "../core/Constants";
import type { ElementKind } from "../core/Constants";
import type { ProjectileSpec } from "../weapons/Weapon";

// Game importa el spec desde aca ademas de Weapon: se reexporta para no romperlo.
export type { ProjectileSpec } from "../weapons/Weapon";
import type { SegmentBlocker } from "./LineOfSight";
import type { Physics } from "./Physics";

/** Barrido de una esfera del punto A al B, ignorando los handles indicados. */
export type SweepTest = (
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  radius: number,
  ignore: ReadonlySet<number>,
) => number | null;

/** Donde corta un Pilar el tramo del proyectil. La geometria vive en LineOfSight. */
export type BlockerTest = SegmentBlocker;

/** Un golpe resuelto por el barrido (o por el fusible / el alcance). */
export interface BulletHit {
  /** -1 cuando lo que explota es el fusible o el alcance, sin collider tocado. */
  handle: number;
  damage: number;
  position: THREE.Vector3;
  blastRadius?: number;
  /** Estado que deja el proyectil. Sin elemento, el golpe es de un detonador. */
  element?: ElementKind;
}

/** Handle imposible: marca un estallido sin collider tocado. */
export const NO_COLLIDER_HANDLE = -1;

/** Numeros de presentacion del proyectil que no viven en Constants. */
export const BULLET_TUNING = {
  sphereWidthSegments: 10,
  sphereHeightSegments: 8,
  /** Altura de vuelo cuando el origen no define una: el propio radio. */
  defaultFlightHeightFactor: 1,
  /** Longitud minima con la que vale la pena barrer. */
  minSweepDistance: 1e-4,
  /** Tolerancia al comparar la distancia recorrida contra el alcance. */
  rangeEpsilon: 1e-4,
} as const;

/** Deja una zona de fuego donde el proyectil agoto su alcance. */
export type ZoneSink = (
  zone: {
    radius: number;
    duration: number;
    tickDamage: number;
    tickInterval: number;
    element?: ElementKind;
  },
  center: THREE.Vector3,
) => void;

interface Projectile {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  handle: number;
  spec: ProjectileSpec;
  position: THREE.Vector3;
  direction: THREE.Vector3;
  /** Distancia recorrida desde el origen: es lo que mide el alcance. */
  travel: number;
  /** Segundos restantes de fusible; Infinity si el proyectil no tiene. */
  fuse: number;
  /** Rebotes que le quedan contra los bordes de la Arena. */
  bounceLeft: number;
  /** Enemigos ya golpeados: solo crece con perforacion. */
  hitHandles: Set<number>;
}

export class Bullets {
  private readonly live: Projectile[] = [];
  private readonly pendingHits: BulletHit[] = [];
  private readonly geometries = new Map<number, THREE.SphereGeometry>();
  private readonly materials = new Map<number, THREE.MeshBasicMaterial>();
  /** Handles de todos los proyectiles vivos: el barrido los ignora siempre. */
  private readonly liveHandles = new Set<number>();
  /** Copia de trabajo, solo cuando el proyectil perfora y ya tiene bajas. */
  private readonly ignoreScratch = new Set<number>();
  private readonly from = { x: 0, y: 0, z: 0 };
  private readonly to = { x: 0, y: 0, z: 0 };
  private sweep: SweepTest = () => null;
  private blocker: BlockerTest = () => null;
  private zoneSink: ZoneSink = () => {};

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
  ) {}

  setSweepTest(sweep: SweepTest): void {
    this.sweep = sweep;
  }

  /** Quien dice donde termina el tramo cuando hay un Pilar en el medio. */
  setBlockerTest(blocker: BlockerTest): void {
    this.blocker = blocker;
  }

  /** Avisa cuando un proyectil con zona de fuego agota su alcance. */
  setZoneSink(sink: ZoneSink): void {
    this.zoneSink = sink;
  }

  spawn(spec: ProjectileSpec): void {
    if (this.live.length >= GAME.maxProjectiles) return;

    const direction = spec.direction.clone().setY(0);
    if (direction.lengthSq() < BULLET_TUNING.minSweepDistance) direction.set(0, 0, -1);
    direction.normalize();

    const flightY =
      spec.origin.y > 0 ? spec.origin.y : spec.radius * BULLET_TUNING.defaultFlightHeightFactor;
    const mesh = new THREE.Mesh(this.geometryFor(spec.radius), this.materialFor(spec.color));
    mesh.position.set(spec.origin.x, flightY, spec.origin.z);
    this.scene.add(mesh);

    const body = this.physics.createKinematicBall(spec.radius, spec.origin.x, spec.origin.z);
    this.physics.move(body, spec.origin.x, flightY, spec.origin.z);
    const handle = this.physics.colliderOf(body).handle;

    this.liveHandles.add(handle);
    this.live.push({
      mesh,
      body,
      handle,
      spec,
      position: mesh.position.clone(),
      direction,
      travel: 0,
      fuse: spec.fuse ?? Number.POSITIVE_INFINITY,
      bounceLeft: spec.bounce === true ? 1 : 0,
      hitHandles: new Set<number>(),
    });
  }

  update(dt: number): void {
    const delta = Math.max(0, dt);
    for (let index = this.live.length - 1; index >= 0; index -= 1) {
      const projectile = this.live[index];

      // Fusible: si no toco nada, explota igual donde esta.
      if (Number.isFinite(projectile.fuse)) {
        projectile.fuse -= delta;
        if (projectile.fuse <= 0) {
          this.detonate(index);
          continue;
        }
      }

      const remaining = projectile.spec.range - projectile.travel;
      if (projectile.spec.speed <= 0 || remaining <= BULLET_TUNING.rangeEpsilon) {
        this.settle(index);
        continue;
      }
      const step = Math.min(projectile.spec.speed * delta, remaining);
      if (step <= BULLET_TUNING.minSweepDistance) continue;

      const start = projectile.position;
      this.from.x = start.x;
      this.from.y = start.y;
      this.from.z = start.z;
      this.to.x = start.x + projectile.direction.x * step;
      this.to.y = start.y;
      this.to.z = start.z + projectile.direction.z * step;

      // El pilar recorta el tramo antes del barrido: el estallido cae en su cara y no
      // adentro, y detras de la cobertura no hay nada que golpear.
      const blocked = this.blocker(this.from, this.to, projectile.spec.radius);
      if (blocked !== null) {
        this.to.x = this.from.x + (this.to.x - this.from.x) * blocked;
        this.to.z = this.from.z + (this.to.z - this.from.z) * blocked;
      }

      const hit = this.sweep(this.from, this.to, projectile.spec.radius, this.ignoreFor(projectile));
      const advanced = Math.hypot(this.to.x - this.from.x, this.to.z - this.from.z);
      start.set(this.to.x, this.to.y, this.to.z);
      projectile.travel += advanced;
      this.syncBody(projectile);

      if (hit !== null && !projectile.hitHandles.has(hit) && this.registerHit(projectile, hit)) {
        this.removeAt(index);
        continue;
      }
      if (blocked !== null) {
        // Mato contra la cobertura: la granada estalla ahi y el lanzallamas deja su
        // fuego del lado de aca. No hay rebote: el Rebote es una propiedad, no la base.
        this.settle(index);
        continue;
      }
      if (this.bounceOffArena(projectile)) {
        this.removeAt(index);
        continue;
      }
      if (projectile.travel >= projectile.spec.range - BULLET_TUNING.rangeEpsilon) {
        this.settle(index);
      }
    }
  }

  /** Golpes resueltos en el ultimo update (el dano se aplica en Game). */
  drainHits(): BulletHit[] {
    const hits = this.pendingHits.slice();
    this.pendingHits.length = 0;
    return hits;
  }

  clear(): void {
    for (let index = this.live.length - 1; index >= 0; index -= 1) this.removeAt(index);
    this.pendingHits.length = 0;
  }

  get count(): number {
    return this.live.length;
  }

  /**
   * Posiciones DIBUJADAS de los proyectiles vivos (las de la malla, no las
   * logicas): el gate compara dos muestras y exige que avancen.
   */
  positions(): { x: number; z: number }[] {
    return this.live.map((projectile) => ({
      x: projectile.mesh.position.x,
      z: projectile.mesh.position.z,
    }));
  }

  /** Registra el golpe. Devuelve true si el proyectil muere con el. */
  private registerHit(projectile: Projectile, handle: number): boolean {
    projectile.hitHandles.add(handle);
    this.pendingHits.push({
      handle,
      damage: projectile.spec.damage,
      position: projectile.position.clone(),
      blastRadius: projectile.spec.blastRadius,
      element: projectile.spec.element,
    });
    // La granada estalla con el primer contacto; sin perforacion el tiro muere.
    return projectile.spec.blastRadius !== undefined || projectile.spec.pierce !== true;
  }

  /** El proyectil agoto el alcance: deja su zona de fuego o estalla, y se retira. */
  private settle(index: number): void {
    const projectile = this.live[index];
    const zone = projectile.spec.zone;
    if (zone) {
      this.zoneSink(zone, projectile.position.clone());
    } else if (projectile.spec.blastRadius !== undefined) {
      this.pendingHits.push({
        handle: NO_COLLIDER_HANDLE,
        damage: projectile.spec.damage,
        position: projectile.position.clone(),
        blastRadius: projectile.spec.blastRadius,
      });
    }
    this.removeAt(index);
  }

  /** Vencio el fusible: explota donde esta, sin collider tocado. */
  private detonate(index: number): void {
    const projectile = this.live[index];
    if (projectile.spec.blastRadius !== undefined) {
      this.pendingHits.push({
        handle: NO_COLLIDER_HANDLE,
        damage: projectile.spec.damage,
        position: projectile.position.clone(),
        blastRadius: projectile.spec.blastRadius,
      });
    }
    this.removeAt(index);
  }

  /**
   * Los muros no detienen nada: el borde solo refleja una vez al proyectil que
   * trae bounce. Devuelve true si hay que retirar el proyectil.
   */
  private bounceOffArena(projectile: Projectile): boolean {
    const limitX = ARENA.width / 2 - projectile.spec.radius;
    const limitZ = ARENA.depth / 2 - projectile.spec.radius;
    const position = projectile.position;
    const outsideX = position.x > limitX || position.x < -limitX;
    const outsideZ = position.z > limitZ || position.z < -limitZ;
    if (!outsideX && !outsideZ) return false;
    if (projectile.bounceLeft <= 0) return true;

    if (outsideX) {
      position.x = THREE.MathUtils.clamp(position.x, -limitX, limitX);
      projectile.direction.x *= -1;
    }
    if (outsideZ) {
      position.z = THREE.MathUtils.clamp(position.z, -limitZ, limitZ);
      projectile.direction.z *= -1;
    }
    projectile.bounceLeft -= 1;
    this.syncBody(projectile);
    return false;
  }

  private syncBody(projectile: Projectile): void {
    // La malla sigue a la posicion logica: sin esto el proyectil se dibuja quieto
    // en el punto de origen mientras el barrido ya viajo.
    projectile.mesh.position.copy(projectile.position);
    this.physics.move(
      projectile.body,
      projectile.position.x,
      projectile.position.y,
      projectile.position.z,
    );
  }

  private ignoreFor(projectile: Projectile): ReadonlySet<number> {
    if (projectile.hitHandles.size === 0) return this.liveHandles;
    this.ignoreScratch.clear();
    for (const handle of this.liveHandles) this.ignoreScratch.add(handle);
    for (const handle of projectile.hitHandles) this.ignoreScratch.add(handle);
    return this.ignoreScratch;
  }

  private removeAt(index: number): void {
    const projectile = this.live[index];
    this.scene.remove(projectile.mesh);
    this.physics.remove(projectile.body);
    this.liveHandles.delete(projectile.handle);
    this.live.splice(index, 1);
  }

  /** Una geometria esferica por radio: cientos de proyectiles comparten malla. */
  private geometryFor(radius: number): THREE.SphereGeometry {
    const cached = this.geometries.get(radius);
    if (cached) return cached;
    const geometry = new THREE.SphereGeometry(
      radius,
      BULLET_TUNING.sphereWidthSegments,
      BULLET_TUNING.sphereHeightSegments,
    );
    this.geometries.set(radius, geometry);
    return geometry;
  }

  /** Un material por color de arma, compartido por todos sus proyectiles. */
  private materialFor(color: number): THREE.MeshBasicMaterial {
    const cached = this.materials.get(color);
    if (cached) return cached;
    const material = new THREE.MeshBasicMaterial({ color });
    this.materials.set(color, material);
    return material;
  }
}
