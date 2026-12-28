import { ELITE, GAME, HORDES, WAVES } from "../core/Constants";
import type { EliteKind, EnemyKind } from "../core/Constants";

export interface SpawnOrder {
  kind: EnemyKind;
  /** Multiplicador de vida de la oleada. */
  hpScale: number;
  /** Multiplicador de dano de la oleada: crece menos que la vida. */
  damageScale: number;
  /** Multiplicador de velocidad de la oleada: sube mas tarde y con tope. */
  speedScale: number;
  /** Variante de Elite, o null en el goteo comun. */
  elite: EliteKind | null;
}

/** Un perfil de Horda tal como lo consume el gestor. */
export interface HordeProfile {
  readonly id: string;
  readonly chaserShare: number;
  readonly tanks: number;
  readonly label: string;
}

/**
 * Ritmo de la partida: goteo continuo mas una horda cada WAVES.hordeEvery segundos.
 *
 * Las Hordas no son todas iguales: rotan entre tres perfiles (Enjambre, Fuego Cruzado y
 * Escolta) para que cada asalto se lea distinto, y desde la tercera Oleada encabezan con
 * una Elite. El goteo sigue siendo el ruido de fondo; la Horda es el evento.
 */
export class WaveManager {
  wave = 1;
  hordeActive = false;
  /** Se pone en true el frame en que cambia la oleada, para que Game suene. */
  waveChanged = false;
  /** Perfil de la Horda en curso, para que el HUD o el gate lo consulten. */
  hordeId: string | null = null;
  /** Nombre legible del perfil en curso. */
  hordeLabel: string | null = null;

  private dripTimer: number;
  private hordeTimer: number = WAVES.firstHordeDelay;
  private hordeWindow = 0;
  private pending: SpawnOrder[] = [];
  private spawnCooldown = 0;
  /** Rota el perfil de Horda: nunca dos iguales seguidas. */
  private hordeIndex = 0;

  constructor(
    private readonly spawn: (order: SpawnOrder) => void,
    private readonly rng: () => number = Math.random,
  ) {
    this.dripTimer = this.dripInterval;
  }

  /**
   * Vida compuesta por Oleada: cada una multiplica sobre la anterior. Es la palanca de
   * dificultad que se siente como "cada vez cuesta mas matar", con tope.
   */
  get hpScale(): number {
    return Math.min(WAVES.hpCap, Math.pow(1 + WAVES.hpGrowth, this.wave - 1));
  }

  /**
   * Dano lineal y mas suave: la dificultad sube matando mas despacio, no borrando al
   * Jugador de un golpe.
   */
  get damageScale(): number {
    return 1 + (this.wave - 1) * WAVES.damageGrowth;
  }

  /**
   * La velocidad sube mas despacio que la vida y con tope: es la unica estadistica que
   * el Jugador no puede compensar con dano.
   */
  get speedScale(): number {
    const waves = Math.max(0, this.wave - WAVES.speedGrowthFromWave + 1);
    return Math.min(WAVES.speedCap, 1 + waves * WAVES.speedGrowth);
  }

  get dripInterval(): number {
    const progress = Math.min(1, (this.wave - 1) / Math.max(1, WAVES.dripRampWaves - 1));
    return WAVES.dripMin + (WAVES.dripMax - WAVES.dripMin) * progress;
  }

  update(dt: number, aliveEnemies: number): void {
    this.waveChanged = false;

    this.hordeTimer -= dt;
    if (this.hordeTimer <= 0) {
      this.hordeTimer = WAVES.hordeEvery;
      this.beginHorde();
    }

    if (this.hordeActive) {
      this.hordeWindow -= dt;
      if (this.hordeWindow <= 0) this.hordeActive = false;
    }

    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = this.dripInterval;
      this.queue(this.rollKind(WAVES.chaserShare), null);
    }

    this.spawnCooldown -= dt;
    if (this.pending.length > 0 && this.spawnCooldown <= 0 && aliveEnemies + this.pending.length <= GAME.maxEnemies) {
      const order = this.pending.shift();
      if (order) {
        this.spawn(order);
        this.spawnCooldown = WAVES.spawnInterval;
      }
    }
  }

  /** Arranca una Horda ya: lo usa el reloj interno y el gancho de gate. */
  beginHorde(): void {
    this.wave += 1;
    this.waveChanged = true;
    this.hordeActive = true;
    this.hordeWindow = WAVES.hordeWindow;

    const profile: HordeProfile = HORDES.profiles[this.hordeIndex % HORDES.profiles.length];
    this.hordeIndex += 1;
    this.hordeId = profile.id;
    this.hordeLabel = profile.label;

    const size = WAVES.hordeMin + Math.floor(this.rng() * (WAVES.hordeMax - WAVES.hordeMin + 1));
    // Desde la Oleada de Elites, la Horda siempre entra con una: es su pico, no una sorpresa.
    const leader = this.wave >= ELITE.fromWave ? this.rollElite() : null;
    // Desde la segunda Oleada de Elites encabeza con dos: el pico tiene que escalar.
    const second = this.wave >= ELITE.secondFromWave ? this.rollElite() : null;
    for (let index = 0; index < size; index += 1) {
      const elite = index === 0 ? leader : index === 1 ? second : null;
      this.queue(this.rollKind(profile.chaserShare), elite);
    }
    for (let index = 0; index < profile.tanks; index += 1) this.queue("tank", null);
    if (this.wave >= WAVES.extraTankFromWave) this.queue("tank", null);
  }

  /** Chaser o Tirador segun el reparto del perfil: cada Horda tiene su forma. */
  private rollKind(chaserShare: number): EnemyKind {
    return this.rng() < chaserShare ? "chaser" : "shooter";
  }

  private rollElite(): EliteKind {
    const kinds: readonly EliteKind[] = ["swift", "burst", "armored"];
    return kinds[Math.floor(this.rng() * kinds.length)];
  }

  private queue(kind: EnemyKind, elite: EliteKind | null): void {
    this.pending.push({
      kind,
      hpScale: this.hpScale,
      damageScale: this.damageScale,
      speedScale: this.speedScale,
      elite,
    });
  }

  reset(): void {
    this.wave = 1;
    this.hordeActive = false;
    this.hordeWindow = 0;
    this.waveChanged = false;
    this.hordeId = null;
    this.hordeLabel = null;
    this.hordeIndex = 0;
    this.pending.length = 0;
    this.spawnCooldown = 0;
    this.dripTimer = this.dripInterval;
    // Tambien al reiniciar: la primera Horda respeta el arranque amable.
    this.hordeTimer = WAVES.firstHordeDelay;
  }

  get pendingCount(): number {
    return this.pending.length;
  }
}
