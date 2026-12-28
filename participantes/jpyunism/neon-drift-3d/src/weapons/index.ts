/** Punto de entrada del arsenal: las cinco armas y la fabrica. */
export { Weapon, rotateOnPlane } from "./Weapon";
export type { AttackSink, ProjectileSpec } from "./Weapon";
export { PlasmaGun } from "./PlasmaGun";
export { PulseRifle } from "./PulseRifle";
export { GrenadeLauncher } from "./GrenadeLauncher";
export { ElectricBeam } from "./ElectricBeam";
export { Flamethrower } from "./Flamethrower";
export { createWeapon } from "../systems/Arsenal";
