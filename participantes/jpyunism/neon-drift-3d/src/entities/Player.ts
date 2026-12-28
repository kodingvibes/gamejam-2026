import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import { ARENA, COLORS, PLAYER } from "../core/Constants";
import type { Physics } from "../systems/Physics";
import type { PillarField } from "../world/Pillars";
import { instanceAccentMaterials } from "../world/HullMaterials";

/** El Jugador: nave kinematica, la logica decide la posicion y Rapier detecta. */
export class Player {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3(0, 0, 0);
  readonly body: RAPIER.RigidBody;
  readonly colliderHandle: number;

  private readonly placeholder: THREE.Mesh;
  private readonly halo: THREE.Mesh;
  private readonly shieldMesh: THREE.Mesh;
  private model: THREE.Object3D | null = null;
  private yaw = 0;
  private shieldFraction = 1;
  private invulnerable = false;

  constructor(scene: THREE.Scene, physics: Physics) {
    this.body = physics.createKinematicBall(PLAYER.radius, this.position.x, this.position.z);
    this.colliderHandle = physics.colliderOf(this.body).handle;

    this.placeholder = new THREE.Mesh(
      new THREE.ConeGeometry(PLAYER.radius * 0.9, PLAYER.radius * 2.4, 5),
      new THREE.MeshStandardMaterial({
        color: COLORS.player,
        emissive: COLORS.player,
        emissiveIntensity: 1.6,
        roughness: 0.35,
        metalness: 0.5,
      }),
    );
    this.placeholder.rotation.x = Math.PI / 2;
    this.placeholder.position.y = PLAYER.radius;

    this.halo = this.buildHalo();
    this.shieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(PLAYER.radius * 1.55, 1),
      new THREE.MeshBasicMaterial({
        color: COLORS.shield,
        transparent: true,
        opacity: 0.16,
        wireframe: true,
      }),
    );
    this.shieldMesh.position.y = PLAYER.radius;

    this.group.add(this.placeholder);
    this.group.add(this.halo);
    this.group.add(this.shieldMesh);
    scene.add(this.group);
    this.syncVisual();
  }

  private buildHalo(): THREE.Mesh {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(PLAYER.radius * 1.15, PLAYER.radius * 1.35, 32),
      new THREE.MeshBasicMaterial({ color: COLORS.playerAccent, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    return halo;
  }

  /**
   * Cuelga la nave del pack y esconde el cono procedural. Acepta null para que Game pueda
   * pasar el resultado de la carga sin preguntar antes: si falta el arte, queda el cono.
   * El Jugador no usa flash de impacto; los acentos quedan en su intensidad base.
   */
  attachModel(model: THREE.Object3D | null): void {
    if (model === null || this.model !== null) return;
    this.model = model;
    instanceAccentMaterials(model, "player");
    this.group.remove(this.placeholder);
    this.group.add(model);
  }

  move(direction: THREE.Vector2, dt: number, physics: Physics, pillars: PillarField, speedMultiplier = 1): void {
    if (direction.lengthSq() > 0) {
      const step = PLAYER.speed * speedMultiplier * dt;
      this.position.x += direction.x * step;
      this.position.z += direction.y * step;
    }
    pillars.resolve(this.position, PLAYER.radius);
    const limitX = ARENA.width / 2 - PLAYER.radius;
    const limitZ = ARENA.depth / 2 - PLAYER.radius;
    this.position.x = Math.max(-limitX, Math.min(limitX, this.position.x));
    this.position.z = Math.max(-limitZ, Math.min(limitZ, this.position.z));
    physics.move(this.body, this.position.x, PLAYER.radius, this.position.z);
  }

  faceTowards(target: THREE.Vector3): void {
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    if (dx * dx + dz * dz < 0.0001) return;
    this.yaw = Math.atan2(dx, dz);
  }

  /** Direccion de apuntado en el plano (x, z), normalizada. */
  aimDirection(target: THREE.Vector3): THREE.Vector3 {
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-4) return new THREE.Vector3(0, 0, -1);
    return new THREE.Vector3(dx / length, 0, dz / length);
  }

  setShield(fraction: number): void {
    this.shieldFraction = Math.max(0, Math.min(1, fraction));
  }

  setInvulnerable(active: boolean): void {
    this.invulnerable = active;
  }

  syncVisual(time = 0): void {
    this.group.position.set(this.position.x, 0, this.position.z);
    this.group.rotation.y = this.yaw;
    this.shieldMesh.visible = this.shieldFraction > 0.01;
    const shieldPulse = 1 + Math.sin(time * 4) * 0.03;
    this.shieldMesh.scale.setScalar(shieldPulse);
    (this.shieldMesh.material as THREE.MeshBasicMaterial).opacity = 0.08 + this.shieldFraction * 0.14;
    (this.halo.material as THREE.MeshBasicMaterial).opacity = this.invulnerable
      ? 0.2 + Math.abs(Math.sin(time * 18)) * 0.5
      : 0.55;
  }

  reset(): void {
    this.position.set(0, 0, 0);
    this.yaw = 0;
    this.shieldFraction = 1;
    this.invulnerable = false;
    this.syncVisual();
  }

  hasModel(): boolean {
    return this.model !== null;
  }
}
