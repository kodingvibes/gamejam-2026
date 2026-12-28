import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import { Weapon } from "./Weapon";
import type { AttackSink } from "./Weapon";

/**
 * Grenade: projectile lento con radio de explosion y fusible.
 * Explota al primer contacto y tambien cuando vence el fusible; el dano en
 * area lo aplica Game con damageRadius a partir del BulletHit.
 */
export class GrenadeLauncher extends Weapon {
  constructor() {
    super("grenade", WEAPONS.grenade.damage, WEAPONS.grenade.cooldown);
  }

  protected override shoot(
    sink: AttackSink,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): void {
    const spec = WEAPONS.grenade;
    const dir = direction.clone().setY(0).normalize();
    sink.spawnProjectile({
      origin: origin.clone(),
      direction: dir,
      speed: spec.speed,
      radius: spec.radius,
      damage: this.damage,
      range: spec.range,
      color: spec.color,
      blastRadius: spec.blastRadius,
      fuse: spec.fuse,
    });
  }
}
