import * as THREE from "three";
import { ENEMY } from "../core/Constants";
import type { Physics } from "../systems/Physics";
import { Enemy, type EnemyStepContext } from "./EnemyBase";

/**
 * Presentacion del Tank: icosaedro macizo de caras planas, cinturon y aro de piso, para
 * que se lea mucho mas grande y pesado que el Chaser y el Shooter. El radio ya es 2.2
 * veces el de los otros dos.
 */
export const TANK_LOOK = {
  coreScale: 0.92,
  beltRadius: 0.86,
  beltTube: 0.16,
  beltY: 0.72,
  ringRadius: 1,
  ringTube: 0.09,
  ringY: 0.22,
  turnRate: 1.6,
  bobSpeed: 0.9,
  bobAmplitude: 0.05,
} as const;

/** Tank: melee lento y pesado. Absorbe; no tiene ataque a distancia. */
export class Tank extends Enemy {
  private age = 0;

  constructor(
    scene: THREE.Scene,
    physics: Physics,
    x: number,
    z: number,
    hpScale: number,
    damageScale: number,
    speedScale = 1,
  ) {
    super("tank", scene, physics, x, z, hpScale, damageScale, speedScale);
  }

  override step(ctx: EnemyStepContext): void {
    if (this.dying(ctx.dt)) return;
    this.age += ctx.dt;

    const toPlayer = this.towards(ctx.player);
    if (toPlayer.distance > this.radius) {
      const travel = Math.min(ENEMY.tank.speed * this.speedMultiplier * ctx.dt, toPlayer.distance);
      this.advance(ctx, toPlayer.dx * travel, toPlayer.dz * travel);
    } else {
      this.advance(ctx, 0, 0);
    }

    this.facePlayer(ctx.player, ctx.dt, TANK_LOOK.turnRate);
    this.visual.position.y = Math.sin(this.age * TANK_LOOK.bobSpeed) * TANK_LOOK.bobAmplitude;
  }

  protected override buildVisual(): THREE.Object3D {
    const stats = ENEMY.tank;
    const root = new THREE.Group();

    const coreGeometry = new THREE.IcosahedronGeometry(this.radius * TANK_LOOK.coreScale, 0);
    const core = new THREE.Mesh(
      coreGeometry,
      this.own(
        new THREE.MeshStandardMaterial({
          color: stats.color,
          emissive: stats.color,
          emissiveIntensity: 0.9,
          roughness: 0.5,
          metalness: 0.4,
          flatShading: true,
          transparent: true,
        }),
      ),
    );
    core.position.y = this.radius * TANK_LOOK.coreScale;
    root.add(core);

    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(
        this.radius * TANK_LOOK.beltRadius,
        this.radius * TANK_LOOK.beltTube,
        6,
        10,
      ),
      this.own(
        new THREE.MeshStandardMaterial({
          color: stats.accent,
          emissive: stats.accent,
          emissiveIntensity: 0.8,
          roughness: 0.45,
          metalness: 0.5,
          transparent: true,
        }),
      ),
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = this.radius * TANK_LOOK.beltY;
    root.add(belt);

    const ringGeometry = new THREE.TorusGeometry(
      this.radius * TANK_LOOK.ringRadius,
      this.radius * TANK_LOOK.ringTube,
      4,
      12,
    );
    const ring = new THREE.LineSegments(
      new THREE.EdgesGeometry(ringGeometry),
      this.own(new THREE.LineBasicMaterial({ color: stats.accent, transparent: true, opacity: 0.7 })),
    );
    ringGeometry.dispose();
    ring.rotation.x = Math.PI / 2;
    ring.position.y = this.radius * TANK_LOOK.ringY;
    // El aro de piso no es el casco: sobre el modelo del pack sigue leyendose como huella.
    ring.userData.keepOnModel = true;
    root.add(ring);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeometry),
      this.own(
        new THREE.LineBasicMaterial({ color: stats.accent, transparent: true, opacity: 0.6 }),
      ),
    );
    edges.position.copy(core.position);
    root.add(edges);

    return root;
  }
}
