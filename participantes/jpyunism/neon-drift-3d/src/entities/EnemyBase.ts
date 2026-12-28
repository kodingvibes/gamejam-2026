import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import {
  ARENA,
  COLORS,
  ELITE,
  ENEMY,
  KNOCKBACK,
  RUNTIME,
  type EliteKind,
  type EnemyKind,
} from "../core/Constants";
import { createElementalState, type ElementalState } from "../core/Elemental";
import type { Physics } from "../systems/Physics";
import type { PillarField } from "../world/Pillars";
import {
  disposeInstanceMaterials,
  instanceAccentMaterials,
  setEmissiveFlash,
  type EmissiveTarget,
} from "../world/HullMaterials";

export interface EnemyStepContext {
  player: THREE.Vector3;
  dt: number;
  physics: Physics;
  pillars: PillarField;
  /** Dispara un proyectil enemigo (solo Shooter lo usa). */
  fire: (from: THREE.Vector3, direction: THREE.Vector3, damage: number) => void;
  /** Verdadero si entre dos puntos del plano no hay ningun Pilar en el medio. */
  hasLineOfSight: (ax: number, az: number, bx: number, bz: number, radius?: number) => boolean;
}

/**
 * Tuning de presentacion y de muerte. Lo que es gameplay (vida, dano, velocidad,
 * radios y colores) vive en Constants.ENEMY; aca solo esta el escalado por oleada y
 * la animacion de muerte: alpha 0 y escala 0.5, el tween de 200 ms del original. El
 * tempo lo marca RUNTIME.deathFade, que es cuando Game despose el cadaver, asi el
 * encogimiento termina justo sobre la eliminacion.
 */
export const ENEMY_FX = {
  deathDuration: RUNTIME.deathFade,
  deathEndScale: 0.5,
  /** Piso de vida y dano al aplicar el escalado por oleada. */
  minStat: 1,
  /** Cuanto dura el flash de impacto en los acentos del casco. */
  hitFlashDuration: 0.16,
} as const;

interface TrackedMaterial {
  material: THREE.Material;
  opacity: number;
}

/** Ultimo id repartido: identifica a cada Hostil aunque se mueva. */
let nextEnemyId = 1;

/**
 * Base de los tres arquetipos: vida, dano, cuerpo kinematico sensor, visual y muerte.
 * El movimiento y el dano por contacto los decide quien la usa: aca solo se expone
 * damage, se mueve el cuerpo y se resuelven pilares y bordes de la Arena.
 */
export abstract class Enemy {
  readonly id: number = nextEnemyId++;
  readonly kind: EnemyKind;
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly body: RAPIER.RigidBody;
  readonly colliderHandle: number;
  readonly radius: number;
  /** Dano y vida: una Elite los reescribe al nacer, por eso no son de solo lectura. */
  damage: number;
  maxHp: number;
  /** Variante de Elite, o null si es un Hostil comun. */
  elite: EliteKind | null = null;
  hp: number;
  dead = false;
  /** Quemadura y Electrificado de este Hostil: lo consulta Game, nadie mas. */
  readonly status: ElementalState = createElementalState();

  /** Raiz del visual, para que cada arquetipo la gire o la meza sin mover al actor. */
  protected readonly visual: THREE.Object3D;
  protected readonly materials: TrackedMaterial[] = [];
  /** Acentos emisivos de esta instancia: el flash de impacto los enciende y los apaga. */
  private readonly emissives: EmissiveTarget[] = [];
  private flashTimer = 0;
  private modelReady = false;
  private deathTimer = 0;
  /** Escalado de velocidad por Oleada: multiplica la base del arquetipo. */
  private readonly waveSpeed: number;
  /** Empuje acumulado que le queda por recorrer, en metros por segundo. */
  private pushX = 0;
  private pushZ = 0;
  /** Ultimo empuje aplicado: instrumento del gate, no gameplay. */
  private lastPush = 0;

  constructor(
    kind: EnemyKind,
    scene: THREE.Scene,
    physics: Physics,
    x: number,
    z: number,
    hpScale: number,
    damageScale: number,
    speedScale = 1,
  ) {
    const stats = ENEMY[kind];
    // Vida y dano crecen por curvas distintas: el Port sube la dificultad matando mas
    // despacio, no matando al Jugador de un golpe.
    const hpFactor = Number.isFinite(hpScale) && hpScale > 0 ? hpScale : 1;
    const damageFactor = Number.isFinite(damageScale) && damageScale > 0 ? damageScale : 1;
    this.kind = kind;
    this.radius = stats.radius;
    this.maxHp = Math.max(ENEMY_FX.minStat, Math.round(stats.maxHp * hpFactor));
    this.damage = Math.max(ENEMY_FX.minStat, Math.round(stats.damage * damageFactor));
    this.waveSpeed = Number.isFinite(speedScale) && speedScale > 0 ? speedScale : 1;
    this.hp = this.maxHp;
    this.position.set(x, 0, z);
    this.body = physics.createKinematicBall(this.radius, x, z);
    this.colliderHandle = physics.colliderOf(this.body).handle;

    // buildVisual corre dentro de este constructor: cada arquetipo lo arma solo con
    // los campos de la base (radius, kind), nunca con campos propios, que todavia no
    // existen cuando esto se ejecuta.
    this.visual = this.buildVisual();
    this.group.add(this.visual);
    this.group.position.set(x, 0, z);
    scene.add(this.group);
  }

  abstract step(ctx: EnemyStepContext): void;

  /**
   * Inserta la nave del pack dentro del visual del arquetipo. El stand-in procedural se
   * oculta (no se libera: lo comparte el grupo) y la rotacion, el vaiven o los acentos que
   * arma cada clase siguen mandando sobre esta misma raiz. Seguro de llamar una sola vez y
   * con null: en ese caso el procedural se queda como esta.
   */
  setModel(model: THREE.Object3D | null): void {
    if (model === null || this.modelReady) return;
    this.modelReady = true;
    for (const child of this.visual.children) {
      if (child.userData.keepOnModel !== true) child.visible = false;
    }
    this.emissives.push(...instanceAccentMaterials(model, this.kind));
    this.visual.add(model);
  }

  /**
   * Convierte al Hostil en Elite: mas vida, mas dano, mas grande y con su variante.
   * El anillo del piso es lo que la hace legible de un vistazo; el radio fisico no cambia
   * para no tener que recrear el collider.
   */
  setElite(kind: EliteKind): void {
    this.elite = kind;
    this.maxHp = Math.max(ENEMY_FX.minStat, Math.round(this.maxHp * ELITE.hpMul));
    this.hp = this.maxHp;
    this.damage = Math.max(ENEMY_FX.minStat, Math.round(this.damage * ELITE.damageMul));
    this.group.scale.setScalar(ELITE.scale);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(this.radius * 1.7, this.radius * 2.2, 28),
      new THREE.MeshBasicMaterial({
        color: COLORS.elite,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    this.group.add(ring);
  }

  /** La variante veloz se mueve mas: la usan los tres arquetipos al avanzar. */
  get speedMultiplier(): number {
    const elite = this.elite === "swift" ? ELITE.swiftSpeedMul : 1;
    return elite * this.waveSpeed;
  }

  /** true cuando el arquetipo ya dibuja la nave del pack en vez del stand-in. */
  protected hasShipModel(): boolean {
    return this.modelReady;
  }

  /** Version publica para el gate: dice si este Enemigo ya usa el modelo del pack. */
  usesShipModel(): boolean {
    return this.modelReady;
  }

  /**
   * Flash de impacto: sube la emision de los acentos y la deja apagarse sola. Cada enemigo
   * tiene su copia del material emisivo, asi que no enciende a los demas.
   */
  flash(): void {
    this.flashTimer = ENEMY_FX.hitFlashDuration;
    setEmissiveFlash(this.emissives, 1);
  }

  /** Aplica dano. Devuelve true si este golpe lo mata. */
  hit(amount: number): boolean {
    if (this.dead) return false;
    // La Elite blindada aguanta mas mientras esta entera: hay que desgastarla primero.
    const reduced =
      this.elite === "armored" && this.hp > this.maxHp * ELITE.armoredAbove
        ? amount * ELITE.armoredDamageMul
        : amount;
    if (reduced > 0) this.flash();
    this.hp -= reduced;
    if (this.hp > 0) return false;
    this.hp = 0;
    this.dead = true;
    this.deathTimer = 0;
    return true;
  }

  dispose(scene: THREE.Scene, physics: Physics): void {
    scene.remove(this.group);
    physics.remove(this.body);
    this.group.traverse((child) => {
      // El arte del pack es compartido: su geometria y sus materiales cacheados viven fuera
      // del enemigo, y liberarlos aca romperia a todos los que comparten la misma malla.
      if (child.userData.sharedArt === true) return;
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      }
    });
    // Lo unico propio sobre el arte compartido es el acento emisivo clonado por instancia.
    disposeInstanceMaterials(this.emissives);
    this.materials.length = 0;
    this.emissives.length = 0;
  }

  protected abstract buildVisual(): THREE.Object3D;

  /**
   * Registra un material para el fade de muerte. Cada instancia crea los suyos:
   * nada de materiales compartidos entre enemigos.
   */
  protected own<T extends THREE.Material>(material: T): T {
    this.materials.push({ material, opacity: material.opacity });
    if (material instanceof THREE.MeshStandardMaterial) {
      this.emissives.push({ material, base: material.emissiveIntensity });
    }
    return material;
  }

  /**
   * Avanza la animacion de muerte. Devuelve true mientras el enemigo no debe
   * actuar: con dead en true no se mueve, no dispara y el collider deja de importar.
   */
  protected dying(dt: number): boolean {
    this.tickFlash(dt);
    if (!this.dead) return false;
    if (this.deathTimer >= ENEMY_FX.deathDuration) return true;
    this.deathTimer = Math.min(ENEMY_FX.deathDuration, this.deathTimer + dt);
    const progress = this.deathTimer / ENEMY_FX.deathDuration;
    this.group.scale.setScalar(1 + (ENEMY_FX.deathEndScale - 1) * progress);
    for (const tracked of this.materials) {
      tracked.material.opacity = tracked.opacity * (1 - progress);
    }
    return true;
  }

  /** Apaga el flash de impacto aunque el enemigo ya este muriendo. */
  private tickFlash(dt: number): void {
    if (this.flashTimer <= 0) return;
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    setEmissiveFlash(this.emissives, this.flashTimer / ENEMY_FX.hitFlashDuration);
  }

  /**
   * Mueve el cuerpo kinematico: desplaza, saca al actor de los pilares y lo clampa
   * a los bordes de la Arena. El orden importa: resolve puede empujar afuera.
   */
  protected advance(ctx: EnemyStepContext, dx: number, dz: number): void {
    // El empuje entra como velocidad y se extingue solo: sin esto, dos tiros seguidos
    // son un teletransporte y el Hostil aparece del otro lado de un Pilar.
    this.position.x += dx + this.pushX * ctx.dt;
    this.position.z += dz + this.pushZ * ctx.dt;
    const decay = Math.exp(-ctx.dt / KNOCKBACK.decay);
    this.pushX *= decay;
    this.pushZ *= decay;
    ctx.pillars.resolve(this.position, this.radius);
    const limitX = ARENA.width / 2 - this.radius;
    const limitZ = ARENA.depth / 2 - this.radius;
    this.position.x = THREE.MathUtils.clamp(this.position.x, -limitX, limitX);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -limitZ, limitZ);
    ctx.physics.move(this.body, this.position.x, this.radius, this.position.z);
    this.group.position.set(this.position.x, 0, this.position.z);
  }

  /**
   * Empuja al Hostil en una direccion del plano. El Tanque resiste: es la diferencia
   * entre sentirlo pesado y sentirlo inmune.
   */
  push(directionX: number, directionZ: number, strength: number): void {
    if (this.dead || strength <= 0) return;
    const resist = this.kind === "tank" ? KNOCKBACK.tankResistance : 1;
    const amount = strength * resist;
    this.pushX = directionX * amount;
    this.pushZ = directionZ * amount;
    this.lastPush = amount;
  }

  /** Empuje que le queda por recorrer. */
  get pushSpeed(): number {
    return Math.hypot(this.pushX, this.pushZ);
  }

  /** Ultimo empuje aplicado, en metros por segundo: lo lee el gate, no decae. */
  get lastPushSpeed(): number {
    return this.lastPush;
  }

  /** Direccion normalizada hacia el Jugador y distancia en el plano XZ. */
  protected towards(player: THREE.Vector3): { dx: number; dz: number; distance: number } {
    const dx = player.x - this.position.x;
    const dz = player.z - this.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-5) return { dx: 0, dz: 0, distance: 0 };
    return { dx: dx / distance, dz: dz / distance, distance };
  }

  /** Gira el visual hacia el Jugador a una velocidad angular limitada. */
  protected facePlayer(player: THREE.Vector3, dt: number, turnRate: number): void {
    const target = Math.atan2(player.x - this.position.x, player.z - this.position.z);
    const current = this.group.rotation.y;
    const delta = THREE.MathUtils.euclideanModulo(target - current + Math.PI, Math.PI * 2) - Math.PI;
    const step = turnRate * dt;
    this.group.rotation.y = current + THREE.MathUtils.clamp(delta, -step, step);
  }
}
