import { META } from "../core/Constants";
import type { UpgradeId } from "../core/Constants";

/** Bonos que la meta-progresion aporta al empezar un Run. */
export interface RunBonuses {
  damageMultiplier: number;
  speedMultiplier: number;
  /** Escudo maximo extra, en puntos de vida. */
  shieldBonus: number;
  /** Multiplicador de la espera de recarga del escudo: menor es mas rapido. */
  regenMultiplier: number;
  /** Multiplicador del cooldown de las armas: menor es mas cadencia. */
  cadenceMultiplier: number;
}

/** Orden de los cinco ejes: el de la tienda y el de sus atajos 1-5. */
export const UPGRADE_ORDER: readonly UpgradeId[] = ["damage", "speed", "shield", "regen", "cadence"];

interface MetaData {
  coins: number;
  upgrades: Record<UpgradeId, number>;
}

/** Estado de fabrica: sin monedas y sin mejoras. */
function emptyMeta(): MetaData {
  return {
    coins: 0,
    upgrades: { damage: 0, speed: 0, shield: 0, regen: 0, cadence: 0 },
  };
}

/** localStorage, o null si el navegador lo bloquea (modo privado, cuota). */
function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Todo lo leido se valida: nada de basura persistida rompe el juego. */
function sanitize(value: unknown): MetaData {
  const meta = emptyMeta();
  if (typeof value !== "object" || value === null) return meta;
  const record = value as Record<string, unknown>;
  const coins = record["coins"];
  if (typeof coins === "number" && Number.isFinite(coins)) {
    meta.coins = Math.max(0, Math.floor(coins));
  }
  const upgrades = record["upgrades"];
  if (typeof upgrades === "object" && upgrades !== null) {
    const source = upgrades as Record<string, unknown>;
    for (const id of UPGRADE_ORDER) {
      const level = source[id];
      const maxLevel = META.upgrades[id].maxLevel;
      if (typeof level === "number" && Number.isFinite(level)) {
        meta.upgrades[id] = Math.min(maxLevel, Math.max(0, Math.floor(level)));
      }
    }
  }
  return meta;
}

/**
 * Monedas y las cinco mejoras permanentes, persistidas en localStorage bajo
 * META.storageKey con la forma { coins, upgrades }.
 *
 * Cada lectura pasa por sanitize, asi que un valor corrupto queda en 0 en vez
 * de romper el juego. Todo cambio se persiste en el acto: el original perdia
 * las monedas del Run si el jugador salia por otra via y no habia razon para
 * heredar ese bug.
 */
export class MetaProgress {
  private readonly storage: Storage | null;
  private data: MetaData;

  constructor(storage: Storage | null = browserStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  get coins(): number {
    return this.data.coins;
  }

  levelOf(id: UpgradeId): number {
    return this.data.upgrades[id];
  }

  /** Costo en monedas, o -1 si ya esta al maximo. */
  costOf(id: UpgradeId): number {
    const level = this.levelOf(id);
    if (level >= META.upgrades[id].maxLevel) return -1;
    return META.baseCost * Math.pow(2, level);
  }

  buy(id: UpgradeId): boolean {
    const cost = this.costOf(id);
    if (cost < 0 || this.data.coins < cost) return false;
    this.data.coins -= cost;
    this.data.upgrades[id] = this.levelOf(id) + 1;
    this.persist();
    return true;
  }

  /**
   * Bonos que se aplican al empezar un Run. Los pasos salen de META.upgrades,
   * asi que los topes de nivel dejan los multiplicadores lejos de cero
   * (regen 0.55 y cadencia 0.6 con todo al maximo): no hace falta clamping.
   */
  bonuses(): RunBonuses {
    const upgrades = this.data.upgrades;
    return {
      damageMultiplier: 1 + upgrades.damage * META.upgrades.damage.step,
      speedMultiplier: 1 + upgrades.speed * META.upgrades.speed.step,
      shieldBonus: upgrades.shield * META.upgrades.shield.step,
      regenMultiplier: 1 + upgrades.regen * META.upgrades.regen.step,
      cadenceMultiplier: 1 + upgrades.cadence * META.upgrades.cadence.step,
    };
  }

  /** Suma monedas del Run y persiste en el acto. */
  addCoins(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.data.coins += Math.floor(amount);
    this.persist();
  }

  private load(): MetaData {
    if (this.storage === null) return emptyMeta();
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(META.storageKey);
    } catch {
      return emptyMeta();
    }
    if (raw === null) return emptyMeta();
    try {
      return sanitize(JSON.parse(raw));
    } catch {
      return emptyMeta();
    }
  }

  private persist(): void {
    if (this.storage === null) return;
    try {
      this.storage.setItem(META.storageKey, JSON.stringify(this.data));
    } catch {
      /* cuota llena o modo privado: el Run sigue con lo que hay en memoria */
    }
  }
}
