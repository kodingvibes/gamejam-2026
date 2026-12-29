import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import { Weapon } from "./Weapon";
import type { AttackSink } from "./Weapon";

/**
 * Flame: chorro corto que al agotar el alcance deja una zona de fuego.
 *
 * Ojo: en el original el proyectil de fuego llevaba damage 5 (el mismo valor
 * del tick) por un bug. El catalogo del Port fija 12 en WEAPONS.flame.damage,
 * asi que el impacto directo pega 12 y la zona tickea 5; queda avisado.
 * La zona escala su tick con el multiplicador de dano del arma.
 */
export class Flamethrower extends Weapon {
  constructor() {
    super("flame", WEAPONS.flame.damage, WEAPONS.flame.cooldown);
  }

  protected override shoot(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): void {
    const spec = WEAPONS.flame;
    const dir = direction.clone().setY(0).normalize();
    sink.spawnProjectile({
      origin: origin.clone(),
      direction: dir,
      speed: spec.speed,
      radius: spec.radius,
      damage: this.damage,
      range: spec.range,
      color: spec.color,
      // Las llamas queman: son el aplicador de Quemadura y la puerta de la Combustion.
      element: "burn",
      burnShare: spec.burnShare,
      zone: {
        radius: spec.zoneRadius,
        duration: spec.zoneDuration,
        tickDamage: spec.zoneTickDamage * this.damageScale(),
        tickInterval: spec.zoneTickInterval,
        element: "burn",
      },
    });
  }
}
