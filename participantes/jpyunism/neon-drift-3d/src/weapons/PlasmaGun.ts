import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import { Weapon } from "./Weapon";
import type { AttackSink } from "./Weapon";

/** Plasma: un projectile recto, equilibrado. Es el arma de referencia del catalogo. */
export class PlasmaGun extends Weapon {
  constructor() {
    super("plasma", WEAPONS.plasma.damage, WEAPONS.plasma.cooldown);
  }

  protected override shoot(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): void {
    const spec = WEAPONS.plasma;
    const dir = direction.clone().setY(0).normalize();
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
