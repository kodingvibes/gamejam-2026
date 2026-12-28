/**
 * Base de las cinco armas del Port y el contrato con el que Game dispara.
 *
 * Un arma no conoce la escena: recibe un AttackSink y le pide proyectiles o
 * dano instantaneo. Todo el tuning sale de WEAPONS en core/Constants; aca solo
 * viven los multiplicadores de dano y cadencia, que son estado de runtime.
 */
import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import type { ElementKind, WeaponEvolution, WeaponId } from "../core/Constants";

/** Un proyectil tal como lo pide un arma. Bullets lo resuelve; Game aplica el dano. */
export interface ProjectileSpec {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  speed: number;
  radius: number;
  damage: number;
  range: number;
  color: number;
  /** Enemigos que atraviesa sin morir: es un presupuesto, no un interruptor. */
  pierce?: number;
  /** Empuje que aplica al impactar, en metros por segundo. */
  knockback?: number;
  /** Rebotes que le quedan antes de morir. */
  bounce?: number;
  /** Explota al tocar o al vencer: Game aplica el dano en area. */
  blastRadius?: number;
  /** Fusible en segundos: si no toca nada, explota igual. */
  fuse?: number;
  /** Estado elemental que deja al impactar. Sin elemento es un detonador. */
  element?: ElementKind;
  /** Al agotar el alcance deja una zona de fuego. */
  zone?: {
    radius: number;
    duration: number;
    tickDamage: number;
    tickInterval: number;
    /** La zona tambien aplica estado: el piso en llamas quema. */
    element?: ElementKind;
  };
}

/** Lo que un arma necesita del mundo para disparar. Lo implementa Game. */
export interface AttackSink {
  spawnProjectile(spec: ProjectileSpec): void;
  /** Dano instantaneo en cono; devuelve cuantos enemigos toco. */
  damageCone(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    range: number,
    halfAngle: number,
    damage: number,
    element?: ElementKind,
  ): number;
  /** Dano instantaneo en circulo. */
  damageRadius(center: THREE.Vector3, radius: number, damage: number, element?: ElementKind): number;
  /** SFX del arma. */
  onFire(id: WeaponId): void;
}

/**
 * Rota una direccion plana (plano XZ) alrededor del eje Y.
 * Los angulos crecen hacia la izquierda del apuntado, igual que en el original.
 */
export function rotateOnPlane(direction: THREE.Vector3, angle: number): THREE.Vector3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return new THREE.Vector3(
    direction.x * cos + direction.z * sin,
    0,
    -direction.x * sin + direction.z * cos,
  );
}

export abstract class Weapon {
  readonly id: WeaponId;
  readonly name: string;
  damage: number;
  cooldown: number;
  /** Evolucion aplicada, o null. Es unica por Arma y no se puede repetir. */
  evolution: WeaponEvolution | null = null;

  private readonly baseDamage: number;
  private readonly baseCooldown: number;
  /** Instante del ultimo disparo; -Infinito deja el arma lista desde el arranque. */
  private lastFiredAt = Number.NEGATIVE_INFINITY;

  protected constructor(id: WeaponId, damage: number, cooldown: number) {
    this.id = id;
    this.name = WEAPONS[id].name;
    this.damage = damage;
    this.cooldown = cooldown;
    this.baseDamage = damage;
    this.baseCooldown = cooldown;
  }

  /** true si paso su cooldown; no dispara. */
  ready(now: number): boolean {
    return now - this.lastFiredAt >= this.cooldown;
  }

  /** Dispara si puede. Devuelve true si disparo. */
  fire(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    now: number,
  ): boolean {
    if (!this.ready(now)) return false;
    this.lastFiredAt = now;
    this.shoot(sink, origin, direction);
    sink.onFire(this.id);
    return true;
  }

  /**
   * Abanico con un solo cooldown (Triple Shot): dispara la misma arma en cada
   * angulo relativo a direction. Sin angulos dispara recto, como fire().
   */
  fireFan(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    angles: number[],
    now: number,
  ): boolean {
    if (!this.ready(now)) return false;
    this.lastFiredAt = now;
    const base = direction.clone().setY(0);
    if (base.lengthSq() < 1e-8) base.set(0, 0, -1);
    base.normalize();
    if (angles.length === 0) {
      this.shoot(sink, origin, base);
    } else {
      for (const angle of angles) this.shoot(sink, origin, rotateOnPlane(base, angle));
    }
    sink.onFire(this.id);
    return true;
  }

  /** Fija el multiplicador de dano sobre el valor base del catalogo (no acumula). */
  setDamageMultiplier(multiplier: number): void {
    this.damage = this.baseDamage * Math.max(0, multiplier);
  }

  /** Fija el multiplicador de cadencia sobre el cooldown base (no acumula). */
  setCadenceMultiplier(multiplier: number): void {
    this.cooldown = this.baseCooldown * Math.max(0, multiplier);
  }

  /** Aplica la Evolucion: multiplicadores y propiedades de proyectil. */
  applyEvolution(evolution: WeaponEvolution): void {
    this.evolution = evolution;
  }

  /** Segundos restantes de cooldown, para el HUD. */
  cooldownLeft(now: number): number {
    if (this.lastFiredAt === Number.NEGATIVE_INFINITY) return 0;
    return Math.max(0, this.cooldown - (now - this.lastFiredAt));
  }

  /** Cuanto se aparta el dano actual del catalogo: escala los efectos por tick. */
  protected damageScale(): number {
    return this.baseDamage > 0 ? this.damage / this.baseDamage : 1;
  }

  /** Un disparo sin chequear cooldown: lo llaman fire() y fireFan(). */
  protected abstract shoot(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): void;
}
