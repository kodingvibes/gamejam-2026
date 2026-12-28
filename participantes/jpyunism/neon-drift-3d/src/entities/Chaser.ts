import * as THREE from "three";
import { ENEMY } from "../core/Constants";
import type { Physics } from "../systems/Physics";
import { Enemy, type EnemyStepContext } from "./EnemyBase";

/**
 * Presentacion del Chaser: octaedro neon con contorno, el mismo lenguaje visual del
 * enemigo que ya existia. Gira y flota para leerse como algo vivo aunque la silueta
 * sea radial.
 */
export const CHASER_LOOK = {
  coreScale: 1.15,
  haloScale: 1.45,
  spinSpeed: 1.6,
  bobSpeed: 2.2,
  bobAmplitude: 0.12,
  haloOpacity: 0.9,
  /** Con casco real la nave encara al Jugador en vez de girar: giro y banqueo de reemplazo. */
  modelTurnRate: 7,
  modelBankSpeed: 3.4,
  modelBank: 0.14,
} as const;

/** Chaser: melee basico que va directo al Jugador. Presiona; no tiene ataque a distancia. */
export class Chaser extends Enemy {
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
    super("chaser", scene, physics, x, z, hpScale, damageScale, speedScale);
  }

  override step(ctx: EnemyStepContext): void {
    if (this.dying(ctx.dt)) return;
    this.age += ctx.dt;

    const toPlayer = this.towards(ctx.player);
    if (toPlayer.distance > this.radius) {
      const travel = Math.min(ENEMY.chaser.speed * this.speedMultiplier * ctx.dt, toPlayer.distance);
      this.advance(ctx, toPlayer.dx * travel, toPlayer.dz * travel);
    } else {
      // Ya esta encima: igual se sincroniza el cuerpo, porque el contacto lo resuelve Game.
      this.advance(ctx, 0, 0);
    }

    if (this.hasShipModel()) {
      // Con el casco del pack un giro continuo se leeria como un trompo: la nave encara al
      // Jugador como los otros arquetipos y el vaiven pasa a ser un banqueo suave.
      this.facePlayer(ctx.player, ctx.dt, CHASER_LOOK.modelTurnRate);
      this.visual.rotation.z = Math.sin(this.age * CHASER_LOOK.modelBankSpeed) * CHASER_LOOK.modelBank;
    } else {
      this.visual.rotation.y += ctx.dt * CHASER_LOOK.spinSpeed;
    }
    this.visual.position.y = Math.sin(this.age * CHASER_LOOK.bobSpeed) * CHASER_LOOK.bobAmplitude;
  }

  protected override buildVisual(): THREE.Object3D {
    const stats = ENEMY.chaser;
    const root = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(this.radius * CHASER_LOOK.coreScale, 0),
      this.own(
        new THREE.MeshStandardMaterial({
          color: stats.color,
          emissive: stats.color,
          emissiveIntensity: 1.5,
          roughness: 0.3,
          metalness: 0.55,
          transparent: true,
        }),
      ),
    );
    core.position.y = this.radius;
    root.add(core);

    const haloGeometry = new THREE.OctahedronGeometry(this.radius * CHASER_LOOK.haloScale, 0);
    const halo = new THREE.LineSegments(
      new THREE.EdgesGeometry(haloGeometry),
      this.own(
        new THREE.LineBasicMaterial({
          color: stats.accent,
          transparent: true,
          opacity: CHASER_LOOK.haloOpacity,
        }),
      ),
    );
    haloGeometry.dispose();
    halo.position.y = this.radius;
    root.add(halo);

    return root;
  }
}
