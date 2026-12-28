import { WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";

/**
 * DPS teorico de un Arma: el dano de un disparo, contando los perdigones que
 * salen juntos, dividido la cadencia. Se deriva de WEAPONS y no de una tabla
 * paralela a mano: si se retunea un Arma, la tarjeta del Menu se entera sola.
 */
export function weaponDps(id: WeaponId): number {
  const weapon = WEAPONS[id];
  if (weapon.cooldown <= 0) return 0;
  // Solo Pulse declara perdigones; el resto pega una vez por disparo.
  const pellets = "pellets" in weapon ? weapon.pellets : 1;
  return (weapon.damage * pellets) / weapon.cooldown;
}

/** DPS redondeado: la tarjeta muestra la cifra, no los decimales de la formula. */
export function weaponDpsLabel(id: WeaponId): string {
  return "DPS " + Math.round(weaponDps(id));
}
