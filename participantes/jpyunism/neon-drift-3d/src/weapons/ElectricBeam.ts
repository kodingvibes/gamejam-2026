import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import { Weapon } from "./Weapon";
import type { AttackSink } from "./Weapon";

/**
 * Electric: rayo instantaneo, sin proyectil. Cada disparo pega un cono de
 * +-halfAngle alrededor del apuntado y toca a todos los enemigos dentro.
 */
export class ElectricBeam extends Weapon {
  constructor() {
    super("electric", WEAPONS.electric.damage, WEAPONS.electric.cooldown);
  }

  protected override shoot(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): void {
    const spec = WEAPONS.electric;
    const dir = direction.clone().setY(0).normalize();
    // El rayo electrifica: es el aplicador de Electrificado y la puerta del Arco en Cadena.
    sink.damageCone(origin.clone(), dir, spec.range, spec.halfAngle, this.damage, "shock");
  }
}
