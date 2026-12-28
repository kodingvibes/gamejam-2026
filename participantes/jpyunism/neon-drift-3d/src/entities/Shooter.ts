import * as THREE from "three";
import { ELITE, ENEMY } from "../core/Constants";
import type { Physics } from "../systems/Physics";
import { Enemy, type EnemyStepContext } from "./EnemyBase";

/**
 * Presentacion del Shooter: dodecaedro amarillo con base y boca, para que se lea a la
 * legible distinto del octaedro rosa del Chaser. La boca apunta al Jugador.
 */
export const SHOOTER_LOOK = {
  coreScale: 1.05,
  baseRadius: 0.9,
  baseHeight: 0.18,
  baseY: 0.35,
  muzzleRadius: 0.3,
  muzzleLength: 0.65,
  muzzleZ: 1.05,
  turnRate: 6,
  bobSpeed: 1.4,
  bobAmplitude: 0.08,
  /** Segundos que aguanta rodeando antes de invertir el sentido del rodeo. */
  strafeFlip: 1.2,
} as const;

/**
 * Shooter: controla espacio. Retrocede si el Jugador se le acerca mas que la banda
 * muerta, avanza si esta mas lejos y se queda quieto adentro; siempre mira al Jugador
 * y dispara cada fireInterval.
 */
export class Shooter extends Enemy {
  private age = 0;
  private cooldown = 0;
  /** Sentido del rodeo cuando no tiene Línea de Vision: alterna para no orbitar. */
  private strafeSign = 1;
  private strafeTimer = 0;

  constructor(
    scene: THREE.Scene,
    physics: Physics,
    x: number,
    z: number,
    hpScale: number,
    damageScale: number,
    speedScale = 1,
  ) {
    super("shooter", scene, physics, x, z, hpScale, damageScale, speedScale);
  }

  override step(ctx: EnemyStepContext): void {
    if (this.dying(ctx.dt)) return;
    this.age += ctx.dt;

    const stats = ENEMY.shooter;
    const toPlayer = this.towards(ctx.player);
    const near = stats.preferredDistance - stats.deadband;
    const far = stats.preferredDistance + stats.deadband;
    const travel = stats.speed * this.speedMultiplier * ctx.dt;

    // Sin Línea de Vision no hay disparo: en vez de quedarse plantado detras del
    // Pilar, rodea buscando angulo, y alterna el sentido para no quedar orbitando.
    // El radio es el del propio proyectil: si la bala no pasa, no hay linea, aunque el
    // rayo fino pase raspando el Pilar.
    const sighted = ctx.hasLineOfSight(
      this.position.x,
      this.position.z,
      ctx.player.x,
      ctx.player.z,
      ENEMY.shooter.projectileRadius,
    );
    if (!sighted) {
      this.strafeTimer += ctx.dt;
      if (this.strafeTimer >= SHOOTER_LOOK.strafeFlip) {
        this.strafeTimer = 0;
        this.strafeSign *= -1;
      }
      this.advance(ctx, -toPlayer.dz * travel * this.strafeSign, toPlayer.dx * travel * this.strafeSign);
    } else if (toPlayer.distance > far) {
      this.advance(ctx, toPlayer.dx * travel, toPlayer.dz * travel);
    } else if (toPlayer.distance < near) {
      this.advance(ctx, -toPlayer.dx * travel, -toPlayer.dz * travel);
    } else {
      this.advance(ctx, 0, 0);
    }

    this.facePlayer(ctx.player, ctx.dt, SHOOTER_LOOK.turnRate);
    this.visual.position.y = Math.sin(this.age * SHOOTER_LOOK.bobSpeed) * SHOOTER_LOOK.bobAmplitude;

    // El reloj de disparo se congela detras de la cobertura: al asomarse no come una
    // bala instantanea, tiene que cumplir su intervalo a la vista como cualquier otro.
    if (!sighted) return;
    this.cooldown += ctx.dt;
    if (this.cooldown < stats.fireInterval) return;
    this.cooldown -= stats.fireInterval;
    if (toPlayer.distance < 1e-5) return;

    const from = new THREE.Vector3(
      this.position.x + toPlayer.dx * this.radius,
      this.radius,
      this.position.z + toPlayer.dz * this.radius,
    );
    if (this.elite === "burst") {
      // Abanico de tres: obliga a moverse en vez de aguantar el disparo.
      const shots = ELITE.burstShots;
      const centre = (shots - 1) / 2;
      for (let index = 0; index < shots; index += 1) {
        const angle = (index - centre) * ELITE.burstSpread;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        ctx.fire(
          from,
          new THREE.Vector3(
            toPlayer.dx * cos + toPlayer.dz * sin,
            0,
            -toPlayer.dx * sin + toPlayer.dz * cos,
          ),
          this.damage,
        );
      }
      return;
    }
    ctx.fire(from, new THREE.Vector3(toPlayer.dx, 0, toPlayer.dz), this.damage);
  }

  protected override buildVisual(): THREE.Object3D {
    const stats = ENEMY.shooter;
    const root = new THREE.Group();

    const coreGeometry = new THREE.DodecahedronGeometry(this.radius * SHOOTER_LOOK.coreScale, 0);
    const core = new THREE.Mesh(
      coreGeometry,
      this.own(
        new THREE.MeshStandardMaterial({
          color: stats.color,
          emissive: stats.color,
          emissiveIntensity: 1.2,
          roughness: 0.35,
          metalness: 0.45,
          transparent: true,
        }),
      ),
    );
    core.position.y = this.radius;
    root.add(core);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(
        this.radius * SHOOTER_LOOK.baseRadius,
        this.radius * SHOOTER_LOOK.baseRadius,
        this.radius * SHOOTER_LOOK.baseHeight,
        6,
      ),
      this.own(
        new THREE.MeshStandardMaterial({
          color: stats.accent,
          emissive: stats.accent,
          emissiveIntensity: 0.6,
          roughness: 0.6,
          metalness: 0.2,
          transparent: true,
        }),
      ),
    );
    base.position.y = this.radius * SHOOTER_LOOK.baseY;
    root.add(base);

    const muzzle = new THREE.Mesh(
      new THREE.ConeGeometry(
        this.radius * SHOOTER_LOOK.muzzleRadius,
        this.radius * SHOOTER_LOOK.muzzleLength,
        4,
      ),
      this.own(
        new THREE.MeshStandardMaterial({
          color: stats.accent,
          emissive: stats.accent,
          emissiveIntensity: 1.4,
          roughness: 0.25,
          metalness: 0.7,
          transparent: true,
        }),
      ),
    );
    // Cono acostado apuntando a +Z, que es hacia donde mira facePlayer.
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, this.radius, this.radius * SHOOTER_LOOK.muzzleZ);
    root.add(muzzle);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeometry),
      this.own(
        new THREE.LineBasicMaterial({ color: stats.accent, transparent: true, opacity: 0.85 }),
      ),
    );
    edges.position.copy(core.position);
    root.add(edges);

    return root;
  }
}
