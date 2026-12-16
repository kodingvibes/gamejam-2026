import { LEVEL_UP, META, OVERDRIVE, PICKUP, PLAYER } from "../core/Constants";
import type { WeaponId } from "../weapons/Weapon";

export type BuildCardCategory = "universal" | "evolution";

export interface BuildCardDef {
  id: string;
  name: string;
  description: string;
  category: BuildCardCategory;
  maxStacks: number;
  minLevel: number;
  weaponId?: WeaponId;
}

export type OverdriveId =
  | "overdrive-frenzy"
  | "overdrive-triple"
  | "overdrive-aegis"
  | "overdrive-magnet";

export interface OverdriveDef {
  id: OverdriveId;
  name: string;
  description: string;
  durationMs: number;
}

export interface RunBuildBaseStats {
  speed: number;
  maxShield: number;
  shieldRechargeRate?: number;
  weapons: ReadonlyArray<{ damage: number; cooldown: number }>;
}

export interface RunBuildComputedStats {
  speed: number;
  maxShield: number;
  shieldRechargeRate: number;
  weapons: Array<{ damage: number; cooldown: number }>;
  magnetRadiusPx: number;
  creditValueMultiplier: number;
  driftCooldownMultiplier: number;
  hotSwapShieldRestore: number;
  bonusBounces: number;
  bonusPierces: number;
  splitPrism: boolean;
  chainDetonation: boolean;
  phaseWake: boolean;
  elementalCatalyst: boolean;
  damageMultiplier: number;
  evolutions: string[];
}

export const RUN_BUILD_CARDS: readonly BuildCardDef[] = [
  // ── 12 Permanent Universal Run Upgrades ───────────────────────────────
  {
    id: "kinetic-amp",
    name: "Amplificador Cinético",
    description: "+18% daño global en armas y reacciones elementales por rango.",
    category: "universal",
    maxStacks: 3,
    minLevel: 1,
  },
  {
    id: "cadence-servos",
    name: "Servos de Cadencia",
    description: "-14% enfriamiento de disparo por rango.",
    category: "universal",
    maxStacks: 3,
    minLevel: 1,
  },
  {
    id: "neon-thrusters",
    name: "Propulsores Neón",
    description: "+12% velocidad de movimiento base por rango.",
    category: "universal",
    maxStacks: 3,
    minLevel: 1,
  },
  {
    id: "aegis-capacitor",
    name: "Condensador Aegis",
    description: "+30 Escudo máximo y +20% recarga de Escudo por rango.",
    category: "universal",
    maxStacks: 3,
    minLevel: 1,
  },
  {
    id: "magnet-field",
    name: "Campo Magnético",
    description: "+55 px radio de imán y +15% valor de Créditos por rango.",
    category: "universal",
    maxStacks: 2,
    minLevel: 1,
  },
  {
    id: "vector-bounce",
    name: "Rebote Vectorial",
    description: "+1 Rebote dual por proyectil en Hostiles, Pilares y muros.",
    category: "universal",
    maxStacks: 2,
    minLevel: 1,
  },
  {
    id: "piercing-core",
    name: "Núcleo Perforante",
    description: "+1 Perforación por proyectil sin repetir impacto en el cruce.",
    category: "universal",
    maxStacks: 2,
    minLevel: 1,
  },
  {
    id: "split-prism",
    name: "Prisma de Disparo",
    description: "Añade +2 proyectiles laterales a ±8° con 65% de daño base.",
    category: "universal",
    maxStacks: 1,
    minLevel: 1,
  },
  {
    id: "chain-detonation",
    name: "Reacción en Cadena",
    description: "Los Hostiles explotan al morir en 48 px (14 daño escalado).",
    category: "universal",
    maxStacks: 1,
    minLevel: 1,
  },
  {
    id: "phase-wake",
    name: "Estela de Fase",
    description: "Drift Dash deja 3 nodos eléctricos tras la nave (Electrificado).",
    category: "universal",
    maxStacks: 1,
    minLevel: 1,
  },
  {
    id: "swap-turbine",
    name: "Turbina de Relevo",
    description: "-25% enfriamiento de Drift Dash y Hot-Swap restaura Escudo.",
    category: "universal",
    maxStacks: 2,
    minLevel: 1,
  },
  {
    id: "elemental-catalyst",
    name: "Catalizador Elemental",
    description: "+35% Combustión, +1 salto de Arco en Cadena y +30% duración.",
    category: "universal",
    maxStacks: 1,
    minLevel: 1,
  },

  // ── 10 Weapon Evolutions (2 per weapon, minLevel: 3, equipped only) ──
  {
    id: "evo-plasma-photonic",
    name: "Lanza Fotónica",
    description: "Plasma +40% velocidad, +1 perforación y +25% daño a Tanques/Élites.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "PlasmaGun",
  },
  {
    id: "evo-plasma-nova",
    name: "Núcleo Nova",
    description: "Cada 3.er Plasma genera pulso explosivo de 65 px (80% daño).",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "PlasmaGun",
  },
  {
    id: "evo-pulse-saturation",
    name: "Ráfaga Saturada",
    description: "Pulse dispara 5 perdigones por ráfaga y duplica el knockback.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "PulseRifle",
  },
  {
    id: "evo-pulse-choke",
    name: "Choke Magnético",
    description: "Cierra dispersión Pulse a ±5°, +35% alcance y +25% velocidad.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "PulseRifle",
  },
  {
    id: "evo-grenade-cluster",
    name: "Carga de Racimo",
    description: "Granada libera 3 micro-granadas radiales (42 px, 50% daño).",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "GrenadeLauncher",
  },
  {
    id: "evo-grenade-gravity",
    name: "Pozo Gravitatorio",
    description: "Atrae Hostiles en 110 px hacia el epicentro antes de detonar.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "GrenadeLauncher",
  },
  {
    id: "evo-electric-fork",
    name: "Arco Bifurcado",
    description: "Amplía cono Eléctrico a ±18° y bifurca rayo secundario a 120 px.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "ElectricBeam",
  },
  {
    id: "evo-electric-surge",
    name: "Sobretensión Crítica",
    description: "Cada 6 ticks sobre el mismo Hostil descarga 32 daño crítico.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "ElectricBeam",
  },
  {
    id: "evo-flame-napalm",
    name: "Napalm Cian",
    description: "Zonas Ígneas +45% radio, +1.5s duración y -30% velocidad enemiga.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "Flamethrower",
  },
  {
    id: "evo-flame-jet",
    name: "Chorro Presurizado",
    description: "Llamas perforan Hostiles dejando hasta 3 Zonas Ígneas en vuelo.",
    category: "evolution",
    maxStacks: 1,
    minLevel: LEVEL_UP.EVOLUTION_MIN_LEVEL,
    weaponId: "Flamethrower",
  },
];

export const OVERDRIVE_DEFS: readonly OverdriveDef[] = [
  {
    id: "overdrive-frenzy",
    name: "Hipercadencia",
    description: "-45% cooldown de armas y +20% velocidad por 15s.",
    durationMs: OVERDRIVE.DURATION_MS,
  },
  {
    id: "overdrive-triple",
    name: "Triple Abanico",
    description: "Dispara 3 copias en abanico por 15s.",
    durationMs: OVERDRIVE.DURATION_MS,
  },
  {
    id: "overdrive-aegis",
    name: "Escudo Aegis",
    description: "Recarga Escudo al 100% y anula el próximo golpe (15s).",
    durationMs: OVERDRIVE.DURATION_MS,
  },
  {
    id: "overdrive-magnet",
    name: "Pulso Imán",
    description: "Atrae todo el Botín de Arena al instante.",
    durationMs: 0,
  },
];

const LEGACY_CARD_ALIASES: Record<string, string> = {
  "damage-boost": "kinetic-amp",
  "cadence-boost": "cadence-servos",
  "speed-boost": "neon-thrusters",
  "shield-boost": "aegis-capacitor",
  "bouncing-shots": "vector-bounce",
  "piercing-shots": "piercing-core",
  "explosion-on-kill": "chain-detonation",
};

/** Maps historical IDs onto the permanent v2 build catalog. */
export function resolveBuildCardId(id: string): string {
  return LEGACY_CARD_ALIASES[id] ?? id;
}

export function getBuildCardDef(id: string): BuildCardDef | undefined {
  const canonical = resolveBuildCardId(id);
  return RUN_BUILD_CARDS.find((card) => card.id === canonical);
}

export function getOverdriveDef(id: string): OverdriveDef | undefined {
  return OVERDRIVE_DEFS.find((od) => od.id === id);
}

function readStacks(
  ownedStacks: ReadonlyMap<string, number> | Record<string, number>,
  id: string,
): number {
  if (ownedStacks instanceof Map) {
    return ownedStacks.get(id) ?? 0;
  }
  return (ownedStacks as Record<string, number>)[id] ?? 0;
}

/** Filters build cards by player level, equipped weapons, and stack limits. */
export function getEligibleBuildCards(
  level: number,
  equippedWeapons: readonly WeaponId[],
  ownedStacks: ReadonlyMap<string, number> | Record<string, number>,
): BuildCardDef[] {
  return RUN_BUILD_CARDS.filter((card) => {
    if (level < card.minLevel) {
      return false;
    }
    if (
      card.category === "evolution" &&
      (!card.weaponId || !equippedWeapons.includes(card.weaponId))
    ) {
      return false;
    }
    return readStacks(ownedStacks, card.id) < card.maxStacks;
  });
}

/** Samples up to `count` eligible cards without replacement. */
export function sampleBuildOffers(
  level: number,
  equippedWeapons: readonly WeaponId[],
  ownedStacks: ReadonlyMap<string, number> | Record<string, number>,
  count: number = LEVEL_UP.OFFER_COUNT,
  rng: () => number = Math.random,
): BuildCardDef[] {
  const pool = getEligibleBuildCards(level, equippedWeapons, ownedStacks).slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
}

/**
 * Computes all run stats from immutable post-meta bases, owned permanent
 * stacks, and active timed Overdrive IDs so buffs never drift on expiration.
 */
export function computeRunBuildStats(
  base: RunBuildBaseStats,
  ownedStacks: ReadonlyMap<string, number> | Record<string, number>,
  activeOverdriveIds: ReadonlyArray<string>,
): RunBuildComputedStats {
  const overdriveSet = new Set(activeOverdriveIds);
  const hasFrenzy = overdriveSet.has("overdrive-frenzy");

  const kineticAmp = readStacks(ownedStacks, "kinetic-amp");
  const cadenceServos = readStacks(ownedStacks, "cadence-servos");
  const neonThrusters = readStacks(ownedStacks, "neon-thrusters");
  const aegisCap = readStacks(ownedStacks, "aegis-capacitor");
  const magnetField = readStacks(ownedStacks, "magnet-field");
  const vectorBounce = readStacks(ownedStacks, "vector-bounce");
  const piercingCore = readStacks(ownedStacks, "piercing-core");
  const swapTurbine = readStacks(ownedStacks, "swap-turbine");

  const damageMultiplier = 1 + kineticAmp * LEVEL_UP.KINETIC_AMP_PCT;
  const baseCooldownMult = Math.max(
    0.3,
    1 - cadenceServos * LEVEL_UP.CADENCE_SERVOS_PCT,
  );
  const cooldownMultiplier =
    baseCooldownMult * (hasFrenzy ? OVERDRIVE.FRENZY_COOLDOWN_MULT : 1);

  const speedMultiplier =
    (1 + neonThrusters * LEVEL_UP.NEON_THRUSTERS_PCT) *
    (hasFrenzy ? OVERDRIVE.FRENZY_SPEED_MULT : 1);

  const baseRegen = base.shieldRechargeRate ?? PLAYER.SHIELD_RECHARGE_RATE;
  const shieldRechargeRate =
    Math.round(
      baseRegen * (1 + aegisCap * LEVEL_UP.AEGIS_REGEN_PCT_PER_STACK) * 100,
    ) / 100;

  const driftCooldownMultiplier = Math.max(
    0.25,
    1 - swapTurbine * LEVEL_UP.SWAP_TURBINE_DASH_CD_PCT,
  );
  const hotSwapShieldRestore =
    swapTurbine >= 2
      ? LEVEL_UP.SWAP_TURBINE_SHIELD_R2
      : swapTurbine === 1
        ? LEVEL_UP.SWAP_TURBINE_SHIELD_R1
        : 0;

  const evolutions = RUN_BUILD_CARDS.filter(
    (card) =>
      card.category === "evolution" && readStacks(ownedStacks, card.id) > 0,
  ).map((card) => card.id);

  return {
    speed: Math.round(base.speed * speedMultiplier),
    maxShield: Math.round(base.maxShield + aegisCap * LEVEL_UP.AEGIS_SHIELD_PER_STACK),
    shieldRechargeRate,
    weapons: base.weapons.map((weapon) => ({
      damage: Math.round(weapon.damage * damageMultiplier),
      cooldown: Math.max(
        META.MIN_WEAPON_COOLDOWN_MS,
        Math.round(weapon.cooldown * cooldownMultiplier),
      ),
    })),
    magnetRadiusPx:
      PICKUP.BASE_MAGNET_RADIUS_PX +
      magnetField * LEVEL_UP.MAGNET_RADIUS_PER_STACK_PX,
    creditValueMultiplier:
      1 + magnetField * LEVEL_UP.MAGNET_CREDIT_PCT_PER_STACK,
    driftCooldownMultiplier,
    hotSwapShieldRestore,
    bonusBounces: vectorBounce * LEVEL_UP.VECTOR_BOUNCE_PER_STACK,
    bonusPierces: piercingCore * LEVEL_UP.PIERCING_CORE_PER_STACK,
    splitPrism: readStacks(ownedStacks, "split-prism") > 0,
    chainDetonation: readStacks(ownedStacks, "chain-detonation") > 0,
    phaseWake: readStacks(ownedStacks, "phase-wake") > 0,
    elementalCatalyst: readStacks(ownedStacks, "elemental-catalyst") > 0,
    damageMultiplier,
    evolutions,
  };
}
