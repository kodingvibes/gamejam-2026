import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import { Weapon, rotateOnPlane } from "./Weapon";
import type { AttackSink } from "./Weapon";

/**
 * Pulse: tres perlas por disparo, separadas un spread cada una y con un solo
 * cooldown. El abanico se centra en la direccion de apuntado.
 */
export class PulseRifle extends Weapon {
  constructor() {
    super("pulse", WEAPONS.pulse.damage, WEAPONS.pulse.cooldown);
  }

  protected override shoot(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): void {
    const spec = WEAPONS.pulse;
    const base = direction.clone().setY(0).normalize();
    const center = (spec.pellets - 1) / 2;
    for (let pellet = 0; pellet < spec.pellets; pellet += 1) {
      const dir = rotateOnPlane(base, (pellet - center) * spec.spread);
      sink.spawnProjectile({
        origin: origin.clone(),
        direction: dir,
        speed: spec.speed,
        radius: spec.radius,
        damage: this.damage,
        range: spec.range,
        color: spec.color,
      });
    }
  }
}
