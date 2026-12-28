import { COMBO, LEVELUP, PLAYER } from "./Constants";

/** Una ranura de arma del loadout, tal como la muestra el HUD. */
export interface WeaponSlotSnapshot {
  name: string;
  /** Segundos que faltan para poder volver a disparar (0 = lista). */
  cooldown: number;
}

/** Estado observable de un Run. Es lo que el HUD y el gate de Playwright leen. */
/** Una Mejora de Nivel con reloj corriendo, tal como la muestra el HUD. */
export interface BuffSnapshot {
  id: string;
  name: string;
  /** Segundos que le quedan, o el rango si es una Mejora Permanente. */
  remaining: number;
  /** Segundos que duraba al tomarla, o el tope de rango: la barra se escala contra esto. */
  duration: number;
  /** Rango actual cuando es una Mejora Permanente. */
  rank?: number;
  /** Tope de rango de esa Mejora. */
  maxRank?: number;
}

export interface RunSnapshot {
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  wave: number;
  enemies: number;
  kills: number;
  bullets: number;
  elapsed: number;
  playerX: number;
  playerZ: number;
  coins: number;
  level: number;
  xp: number;
  xpNeeded: number;
  weapons: [WeaponSlotSnapshot, WeaponSlotSnapshot];
  activeWeapon: 0 | 1;
  paused: boolean;
  levelingUp: boolean;
  /** Mejoras temporizadas en curso. Vacio cuando no queda ninguna. */
  buffs: BuffSnapshot[];
  /** Perfil de la Horda en curso, o null si no hay ninguna. */
  horde: string | null;
  /** Bajas de la cadena actual. */
  combo: number;
  /** Multiplicador de Creditos que da esa cadena. */
  comboMultiplier: number;
  /** Segundos que le quedan a la ventana de la cadena. */
  comboRemaining: number;
  /** Segundos que le faltan a la Esquiva para volver a estar lista. */
  dashRemaining: number;
  /** Cooldown total de la Esquiva: la barra se escala contra esto. */
  dashCooldown: number;
  /** Segundos que le faltan al relevo de Arma (Hot-Swap) para volver a estar listo. */
  swapRemaining: number;
  /** Cooldown total del relevo: la barra se escala contra esto. */
  swapCooldown: number;
}

export class RunState {
  hp: number = PLAYER.maxHp;
  maxHp: number = PLAYER.maxHp;
  shield: number = PLAYER.shield;
  maxShield: number = PLAYER.shield;
  wave = 1;
  kills = 0;
  alive = true;
  elapsed = 0;
  enemies = 0;
  bullets = 0;
  playerX = 0;
  playerZ = 0;
  coins = 0;
  level = 1;
  xp = 0;
  xpNeeded: number = LEVELUP.firstKills;
  weapons: [WeaponSlotSnapshot, WeaponSlotSnapshot] = [
    { name: "", cooldown: 0 },
    { name: "", cooldown: 0 },
  ];
  activeWeapon: 0 | 1 = 0;
  paused = false;
  levelingUp = false;
  buffs: BuffSnapshot[] = [];
  horde: string | null = null;
  combo = 0;
  comboMultiplier = 1;
  comboRemaining = 0;
  /** Movilidad en espera: sin verlo, el Jugador no sabe cuando puede salir del cerco. */
  dashRemaining = 0;
  dashCooldown: number = PLAYER.dashCooldown;
  swapRemaining = 0;
  swapCooldown: number = COMBO.hotSwapCooldown;

  /** Segundos desde el ultimo golpe: gatea la recarga del escudo. */
  private sinceDamage: number = PLAYER.shieldRegenDelay;

  /** Aplica dano real: primero el escudo, despues la vida. Devuelve el dano absorbido. */
  damage(amount: number): number {
    if (!this.alive || amount <= 0) return 0;
    this.sinceDamage = 0;
    let left = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, left);
      this.shield -= absorbed;
      left -= absorbed;
    }
    if (left > 0) this.hp = Math.max(0, this.hp - left);
    if (this.hp === 0) this.alive = false;
    return amount - left;
  }

  heal(amount: number): void {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /** Recarga del escudo con espera: es lo que hace que el escudo sea un recurso. */
  updateShield(dt: number, maxShield: number, regenRate: number, regenDelay: number): void {
    this.maxShield = maxShield;
    this.shield = Math.min(this.shield, maxShield);
    if (!this.alive) return;
    this.sinceDamage += dt;
    if (this.sinceDamage < regenDelay) return;
    this.shield = Math.min(maxShield, this.shield + regenRate * dt);
  }

  /**
   * Registra una baja en la cadena: suma uno, reinicia la ventana y recalcula el escalon.
   * El multiplicador se lee al pagar los Creditos, no al matar: la cadena vale por lo que
   * se recoge mientras dura.
   */
  registerChainKill(): void {
    this.combo += 1;
    this.comboRemaining = COMBO.window;
    this.refreshCombo();
  }

  /** Extiende la ventana sin sumar bajas: es el premio del Esquive al Limite. */
  extendChain(seconds: number): void {
    if (this.combo <= 0) return;
    this.comboRemaining = Math.min(COMBO.window * 2, this.comboRemaining + seconds);
  }

  /** Corre la ventana de la cadena. Si se agota, la Racha se pierde entera. */
  updateChain(dt: number): void {
    if (this.combo <= 0) return;
    this.comboRemaining -= dt;
    if (this.comboRemaining > 0) return;
    this.combo = 0;
    this.comboRemaining = 0;
    this.comboMultiplier = 1;
  }

  /**
   * Un golpe rompe la cadena: si llego a la vida se pierde entera, si la absorbio el
   * Escudo solo baja un escalon. Es la diferencia entre un susto y un desastre.
   */
  breakChain(fromHealth: boolean): void {
    if (this.combo <= 0) return;
    if (fromHealth) {
      this.combo = 0;
      this.comboRemaining = 0;
      this.comboMultiplier = 1;
      return;
    }
    const tier = this.comboTier();
    this.combo = tier > 0 ? COMBO.tiers[tier - 1] : 0;
    this.refreshCombo();
  }

  /** Escalon actual de la cadena, de 0 al ultimo. */
  private comboTier(): number {
    let tier = 0;
    for (let index = 0; index < COMBO.tiers.length; index += 1) {
      if (this.combo >= COMBO.tiers[index]) tier = index;
    }
    return tier;
  }

  private refreshCombo(): void {
    this.comboMultiplier = COMBO.multipliers[this.comboTier()];
  }

  /** Registra una baja. Devuelve true si con esta baja toca ofrecer un level-up. */
  registerKill(): boolean {
    this.kills += 1;
    this.xp += 1;
    return this.xp >= this.xpNeeded;
  }

  /** Cierra el level-up: sube el nivel y estira el requisito en +4 bajas. */
  completeLevel(): void {
    this.level += 1;
    this.xp = 0;
    this.xpNeeded = LEVELUP.firstKills + LEVELUP.plusKills * (this.level - 1);
  }

  snapshot(): RunSnapshot {
    return {
      alive: this.alive,
      hp: this.hp,
      maxHp: this.maxHp,
      shield: this.shield,
      maxShield: this.maxShield,
      wave: this.wave,
      enemies: this.enemies,
      kills: this.kills,
      bullets: this.bullets,
      elapsed: this.elapsed,
      playerX: this.playerX,
      playerZ: this.playerZ,
      coins: this.coins,
      level: this.level,
      xp: this.xp,
      xpNeeded: this.xpNeeded,
      weapons: [
        { name: this.weapons[0].name, cooldown: this.weapons[0].cooldown },
        { name: this.weapons[1].name, cooldown: this.weapons[1].cooldown },
      ],
      activeWeapon: this.activeWeapon,
      paused: this.paused,
      levelingUp: this.levelingUp,
      horde: this.horde,
      combo: this.combo,
      comboMultiplier: this.comboMultiplier,
      comboRemaining: this.comboRemaining,
      dashRemaining: this.dashRemaining,
      dashCooldown: this.dashCooldown,
      swapRemaining: this.swapRemaining,
      swapCooldown: this.swapCooldown,
      buffs: this.buffs.map((buff) => ({
        id: buff.id,
        name: buff.name,
        remaining: buff.remaining,
        duration: buff.duration,
        rank: buff.rank,
        maxRank: buff.maxRank,
      })),
    };
  }

  reset(): void {
    this.hp = PLAYER.maxHp;
    this.maxHp = PLAYER.maxHp;
    this.shield = PLAYER.shield;
    this.maxShield = PLAYER.shield;
    this.wave = 1;
    this.kills = 0;
    this.alive = true;
    this.elapsed = 0;
    this.enemies = 0;
    this.bullets = 0;
    this.playerX = 0;
    this.playerZ = 0;
    this.coins = 0;
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = LEVELUP.firstKills;
    this.activeWeapon = 0;
    this.paused = false;
    this.levelingUp = false;
    this.buffs = [];
    this.horde = null;
    this.combo = 0;
    this.comboMultiplier = 1;
    this.comboRemaining = 0;
    this.dashRemaining = 0;
    this.swapRemaining = 0;
    this.weapons = [
      { name: this.weapons[0].name, cooldown: 0 },
      { name: this.weapons[1].name, cooldown: 0 },
    ];
    this.sinceDamage = PLAYER.shieldRegenDelay;
  }
}
