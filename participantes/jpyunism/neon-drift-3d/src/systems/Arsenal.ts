/**
 * Arsenal: el loadout de dos ranuras del Jugador y los modificadores que el
 * level-up aplica a las dos armas a la vez. El original alterna con Q y no
 * tiene municion ni recarga: la unica puerta es el cooldown de cada arma.
 */
import type * as THREE from "three";
import type { WeaponId } from "../core/Constants";
import { Weapon } from "../weapons/Weapon";
import type { AttackSink } from "../weapons/Weapon";
import { PlasmaGun } from "../weapons/PlasmaGun";
import { PulseRifle } from "../weapons/PulseRifle";
import { GrenadeLauncher } from "../weapons/GrenadeLauncher";
import { ElectricBeam } from "../weapons/ElectricBeam";
import { Flamethrower } from "../weapons/Flamethrower";

/**
 * Fabrica de armas. Vive aca y no en weapons/Weapon.ts para no cerrar un ciclo
 * de imports: cada subclase extiende Weapon y Weapon no puede importarlas.
 */
export function createWeapon(id: WeaponId): Weapon {
  switch (id) {
    case "plasma":
      return new PlasmaGun();
    case "pulse":
      return new PulseRifle();
    case "grenade":
      return new GrenadeLauncher();
    case "electric":
      return new ElectricBeam();
    case "flame":
      return new Flamethrower();
    default:
      return assertNever(id);
  }
}

function assertNever(id: never): never {
  throw new Error(`Arma desconocida: ${String(id)}`);
}

export class Arsenal {
  readonly weapons: readonly [Weapon, Weapon];

  private index: 0 | 1 = 0;

  constructor(ids: readonly [WeaponId, WeaponId]) {
    this.weapons = [createWeapon(ids[0]), createWeapon(ids[1])];
  }

  get activeIndex(): 0 | 1 {
    return this.index;
  }

  get active(): Weapon {
    return this.weapons[this.index];
  }

  swap(): void {
    this.index = this.index === 0 ? 1 : 0;
  }

  /** Dispara el arma activa respetando su cooldown. */
  fire(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    now: number,
  ): boolean {
    return this.active.fire(sink, origin, direction, now);
  }

  /** Dispara el arma activa en abanico (Triple Shot) con un solo cooldown. */
  fireFan(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    angles: number[],
    now: number,
  ): boolean {
    return this.active.fireFan(sink, origin, direction, angles, now);
  }

  /** Multiplicador combinado de meta-progresion y power-ups: se aplica, no se acumula. */
  setDamageMultiplier(multiplier: number): void {
    for (const weapon of this.weapons) weapon.setDamageMultiplier(multiplier);
  }

  setCadenceMultiplier(multiplier: number): void {
    for (const weapon of this.weapons) weapon.setCadenceMultiplier(multiplier);
  }

  cooldownLeft(now: number): number {
    return this.active.cooldownLeft(now);
  }
}
