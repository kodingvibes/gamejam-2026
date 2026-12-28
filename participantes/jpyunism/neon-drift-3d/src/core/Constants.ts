/**
 * Fuente unica de tuning del Port. Escala metrica: 1 unidad = 1 metro.
 * Ningun valor de gameplay vive fuera de este archivo.
 *
 * Factor de escala contra el original 2D: su cuerpo de Jugador mide 24 px y aca 1 m
 * de diametro, asi que 1 m = 24 px (1 px = 0.0417 m). Las velocidades en px/s se
 * convierten dividiendo por 24, y los rangos y radios lo mismo. Los HP no escalan:
 * el original pega 8-40 por disparo y el Port conserva esa magnitud.
 */

export const ARENA = {
  width: 64,
  depth: 48,
  wallHeight: 1.4,
  wallThickness: 1,
} as const;

export const CAMERA = {
  /** Altura de la camara ortografica sobre el plano de juego. */
  height: 40,
  /** Mitad del alto visible: 25 m de mundo en vertical con viewport 16:10. */
  halfHeight: 12.5,
  /** Ancho minimo visible en vertical angosto, para no encerrar al Jugador en un tubo. */
  minHalfWidth: 13,
  /** Seguimiento suave, en unidades por segundo de amortiguacion. */
  followLerp: 5.5,
} as const;

export const PLAYER = {
  radius: 0.5,
  speed: 9.6,
  maxHp: 100,
  /** Escudo que absorbe dano antes que la vida y se recarga solo. */
  shield: 50,
  shieldRegenDelay: 5,
  shieldRegenRate: 24,
  /** Invulnerabilidad despues de cada golpe: el dano es discreto, no DPS continuo. */
  iFrames: 0.5,
  /** Esquiva: impulso corto con invulnerabilidad, en Espacio. */
  dashSpeed: 26,
  dashDuration: 0.14,
  dashCooldown: 1.2,
  dashIFrames: 0.25,
  /** Invulnerabilidad al arrancar la Run: da tiempo a leer la pantalla. */
  spawnIFrames: 3,
} as const;

/**
 * Tres arquetipos con el mismo proposito que en el original: Chaser presiona,
 * Shooter controla espacio a distancia, Tank absorbe.
 */
export const ENEMY = {
  chaser: {
    radius: 0.6,
    speed: 4.58,
    maxHp: 30,
    damage: 10,
    color: 0xff3ea5,
    accent: 0xff8acb,
  },
  shooter: {
    radius: 0.6,
    speed: 2.5,
    maxHp: 24,
    damage: 8,
    color: 0xffd23e,
    accent: 0xffe98a,
    /** Distancia preferida: 200 px del original. */
    preferredDistance: 8.33,
    /** Banda muerta de 20 px: dentro de ella se queda quieto. */
    deadband: 0.83,
    fireInterval: 2.5,
    projectileSpeed: 8.33,
    projectileRadius: 0.21,
    projectileRange: 14,
  },
  tank: {
    radius: 1.33,
    speed: 1.67,
    maxHp: 160,
    damage: 20,
    color: 0xc04bff,
    accent: 0xe2a1ff,
  },
} as const;

export type EnemyKind = keyof typeof ENEMY;

/** Catalogo de armas. Los cooldowns y alcances salen de la tabla del original. */
export const WEAPONS = {
  plasma: {
    name: "Plasma",
    damage: 15,
    cooldown: 0.3,
    range: 16.7,
    speed: 20.8,
    radius: 0.22,
    color: 0x40e0ff,
    blurb: "Un projectile recto, equilibrado.",
  },
  pulse: {
    name: "Pulse",
    damage: 8,
    cooldown: 0.1,
    range: 14.6,
    speed: 25,
    radius: 0.16,
    color: 0xa9f7ff,
    /** Tres perlas por disparo, separadas este angulo. */
    spread: 0.087,
    pellets: 3,
    blurb: "Tres perlas por disparo: premia la punteria fina.",
  },
  grenade: {
    name: "Grenade",
    damage: 40,
    cooldown: 1.5,
    range: 12.5,
    speed: 14.6,
    radius: 0.28,
    color: 0xff3ec8,
    /** Radio de la explosion: 60 px del original. */
    blastRadius: 2.5,
    /** Fusible: si no toca nada, explota igual. */
    fuse: 0.5,
    blurb: "Explosion en area, cadencia lenta.",
  },
  electric: {
    name: "Electric",
    damage: 5,
    cooldown: 0.05,
    range: 12.5,
    speed: 0,
    radius: 0.2,
    color: 0x9d7bff,
    /** Cono instantaneo de +-10 grados. */
    halfAngle: 0.1745,
    blurb: "Rayo instantaneo en cono: castiga a los que se agrupan.",
  },
  flame: {
    name: "Flame",
    damage: 12,
    cooldown: 0.8,
    range: 10.4,
    speed: 12.5,
    radius: 0.3,
    color: 0xff8a3d,
    /** Al agotar el alcance deja una zona de fuego: 40 px de radio, 2 s. */
    zoneRadius: 1.7,
    zoneDuration: 2,
    zoneTickDamage: 5,
    zoneTickInterval: 0.5,
    blurb: "Chorro corto que deja una zona de fuego.",
  },
} as const;

export type WeaponId = keyof typeof WEAPONS;

/** Orden de las tarjetas del menu y de las armas equipables. */
export const WEAPON_ORDER: readonly WeaponId[] = ["plasma", "pulse", "grenade", "electric", "flame"];

/** Loadout cuando nada mas lo define: el mismo default que el original. */
export const DEFAULT_LOADOUT: readonly [WeaponId, WeaponId] = ["plasma", "pulse"];

/** Catalogo de mejoras entre oleadas: 3 de 9, como el original. */
export const POWERUPS = [
  { id: "speed-boost", name: "Overclock", blurb: "+15% de velocidad de movimiento por 30 s." },
  { id: "damage-boost", name: "Damage Amp", blurb: "+20% de dano de las armas por 30 s." },
  { id: "cadence-boost", name: "Cadence Boost", blurb: "+30% de cadencia por 30 s." },
  { id: "shield-boost", name: "Shield Surge", blurb: "+50 de escudo maximo, lleno, por 30 s." },
  { id: "bouncing-shots", name: "Bouncing Rounds", blurb: "Los tiros rebotan una vez. Permanente." },
  { id: "triple-shot", name: "Triple Shot", blurb: "Abanico de tres tiros por 15 s." },
  { id: "temp-shield", name: "Temp Shield", blurb: "Absorbe un golpe entero por 30 s." },
  { id: "explosion-on-kill", name: "Chain Reaction", blurb: "Los enemigos explotan al morir por 30 s." },
  { id: "piercing-shots", name: "Piercing Rounds", blurb: "Las balas atraviesan enemigos por 15 s." },
] as const;

export type PowerUpId = (typeof POWERUPS)[number]["id"];

export const LEVELUP = {
  /** Bajas para el primer level-up: 8 en el original. */
  firstKills: 8,
  /** Cada nivel pide 4 bajas mas. */
  plusKills: 4,
  /** Opciones ofrecidas por nivel. */
  choices: 3,
} as const;

export const POWERUP_TUNING = {
  speedMultiplier: 1.15,
  damageMultiplier: 1.2,
  cadenceMultiplier: 0.7,
  shieldBonus: 50,
  tempDurations: {
    "speed-boost": 30,
    "damage-boost": 30,
    "cadence-boost": 30,
    "shield-boost": 30,
    "triple-shot": 15,
    "temp-shield": 30,
    "explosion-on-kill": 30,
    "piercing-shots": 15,
  } as Record<string, number>,
  explosionRadius: 1.7,
  explosionDamage: 10,
} as const;

/**
 * Ritmo de la partida. El Port mantiene el espiritu del original (goteo continuo
 * mas una horda periodica) pero spawnea por distancia al Jugador y escala las stats
 * de verdad: el multiplicador del original se calculaba y nunca se usaba.
 */
export const WAVES = {
  /** La primera horda llega mas tarde que las siguientes: tiempo para aprender. */
  firstHordeDelay: 40,
  hordeEvery: 25,
  hordeWindow: 10,
  hordeMin: 6,
  hordeMax: 10,
  dripMin: 3,
  dripMax: 1.6,
  /** Oleada en la que el goteo llega a su ritmo minimo. */
  dripRampWaves: 6,
  /** Chaser 60% / Shooter 40% en el goteo. */
  chaserShare: 0.6,
  /** 1 + 0.1 por oleada, aplicado a HP y dano de los enemigos. */
  statGrowth: 0.1,
  /** A partir de esta oleada la horda suma un Tank extra. */
  extraTankFromWave: 6,
  /** Segundos entre dos apariciones de la cola de spawn. */
  spawnInterval: 0.55,
  /**
   * Aviso previo de cada aparicion: el anillo crece y recien despues entra el Hostil.
   * Sin esto la Oleada aparece encima del Jugador sin que pueda leerla.
   */
  spawnTelegraph: 0.5,
  interWaveDelay: 1.2,
} as const;

/**
 * Racha: la cadena de bajas que multiplica Creditos. Es lo que hace que una buena
 * seguidilla se note en la billetera y no solo en el contador.
 */
export const COMBO = {
  /** Segundos sin matar que aguantan la cadena. */
  window: 4,
  /** Bajas que pide cada escalon (el 0 es el arranque). */
  tiers: [0, 5, 12, 22, 35],
  /** Multiplicador de cada escalon: misma longitud que tiers. */
  multipliers: [1, 1.5, 2, 2.5, 3],
  /** Esquive al Limite: rozar un Hostil o su disparo durante la Esquiva. */
  nearMissRadius: 1.6,
  nearMissCooldownRefund: 0.9,
  nearMissShield: 6,
  nearMissExtension: 2.5,
  /** Hot-Swap: el disparo inaugural tras cambiar de Arma pega mas. */
  hotSwapWindow: 1.5,
  hotSwapCooldown: 2.5,
  hotSwapDamage: 1.35,
} as const;

/** Variante de Elite: cada una cambia como se juega contra ese Hostil. */
export type EliteKind = "swift" | "burst" | "armored";

/**
 * Elites: variantes superiores que aparecen desde la tercera Oleada. Son el pico de
 * dificultad de una Horda y la razon para mirar el borde de la pantalla.
 */
export const ELITE = {
  /** Primera Oleada que puede traer una. */
  fromWave: 3,
  /** Vida y dano extra sobre el arquetipo base. */
  hpMul: 2.4,
  damageMul: 1.3,
  /** Se dibuja mas grande: tiene que leerse distinto a un metro de distancia. */
  scale: 1.22,
  /** swift: mas rapida. */
  swiftSpeedMul: 1.35,
  /** burst: el Tirador dispara un abanico de tres. */
  burstShots: 3,
  burstSpread: 0.21,
  /** armored: aguanta mas mientras esta por encima de la mitad de la vida. */
  armoredDamageMul: 0.75,
  armoredAbove: 0.5,
} as const;

/** Perfil de Horda: rota para que cada asalto se lea distinto. */
export const HORDES = {
  profiles: [
    { id: "swarm", chaserShare: 0.9, tanks: 0, label: "Enjambre" },
    { id: "crossfire", chaserShare: 0.15, tanks: 0, label: "Fuego Cruzado" },
    { id: "escort", chaserShare: 0.55, tanks: 1, label: "Escolta" },
  ],
} as const;

export type HordeId = (typeof HORDES.profiles)[number]["id"];

export const MAP = {
  pillarsMin: 15,
  pillarsMax: 25,
  pillarSizeMin: 1,
  pillarSizeMax: 1.33,
  pillarSeparation: 2.5,
  /** Cuadrado central libre para aparecer (400 px del original). */
  safeSize: 16.7,
  attempts: 30,
} as const;

export const META = {
  storageKey: "neon-drift-3d:meta",
  /** Costo base de cada mejora: 100 * 2^nivel. */
  baseCost: 100,
  upgrades: {
    damage: { maxLevel: 5, step: 0.1, label: "Damage", blurb: "+10% de dano por nivel." },
    speed: { maxLevel: 3, step: 0.08, label: "Speed", blurb: "+8% de velocidad por nivel." },
    shield: { maxLevel: 5, step: 20, label: "Shield", blurb: "+20 de escudo maximo por nivel." },
    regen: { maxLevel: 3, step: -0.15, label: "Regen", blurb: "-15% de espera de recarga por nivel." },
    cadence: { maxLevel: 5, step: -0.08, label: "Cadence", blurb: "-8% de cooldown por nivel." },
  } as const,
} as const;

export type UpgradeId = keyof typeof META.upgrades;

export const AUDIO = {
  musicVolume: 0.32,
  sfxVolume: 0.35,
  storageKey: "neon-drift-3d:audio",
  crossFade: 1,
  menuTrack: "/assets/music/neon_drift_menu.mp3",
  tracks: [
    "/assets/music/neon_drift_battle_1.mp3",
    "/assets/music/neon_drift_battle_2.mp3",
    "/assets/music/neon_drift_battle_3.mp3",
    "/assets/music/neon_drift_battle_4.mp3",
  ],
  /** Tono base de cada arma, tomado de los pitches del original. */
  weaponPitch: {
    plasma: 520,
    pulse: 880,
    grenade: 200,
    electric: 1100,
    flame: 160,
  } as Record<string, number>,
} as const;

export const GAME = {
  maxEnemies: 40,
  maxProjectiles: 90,
  maxEnemyProjectiles: 30,
} as const;

/**
 * Controles tactiles. Los radios son pixeles CSS de presentacion, no de mundo,
 * pero viven aca igual: el stick no tiene numeros sueltos en su clase.
 */
export const TOUCH = {
  /** Radio del stick: el recorrido maximo del dedo desde donde apoyo. */
  stickRadius: 58,
  /** Fraccion del radio que se ignora al arrancar, para no temblar en el centro. */
  deadZone: 0.18,
  /** Radio del boton de disparo. */
  fireRadius: 44,
} as const;

/** Una Evolucion de Arma: transformacion exclusiva de un Arma del Loadout. */
export interface WeaponEvolution {
  id: string;
  /** Arma que evoluciona. */
  weapon: WeaponId;
  name: string;
  blurb: string;
  /** Multiplicadores sobre el arma ya evolucionada. */
  damageMul?: number;
  cadenceMul?: number;
  /** Propiedades de proyectil que la Evolucion regala. */
  pierce?: boolean;
  bounce?: boolean;
  blastRadius?: number;
  rangeMul?: number;
}

/**
 * Las diez Evoluciones de Arma: dos por Arma, exclusivas del Loadout equipado.
 * No son Mejoras de Nivel: no se apilan ni se repiten, cambian el Arma para el resto
 * de la Run y por eso se ofrecen desde el tramo medio-temprano.
 */
export const EVOLUTIONS: readonly WeaponEvolution[] = [
  { id: "plasma-lance", weapon: "plasma", name: "Lanza de Fase", blurb: "+40% de dano y el disparo atraviesa Hostiles.", damageMul: 1.4, pierce: true },
  { id: "plasma-burst", weapon: "plasma", name: "Nucleo Inestable", blurb: "El disparo estalla en area al impactar.", blastRadius: 1.8, damageMul: 0.85 },
  { id: "pulse-ricochet", weapon: "pulse", name: "Rebote Tactico", blurb: "Los perdigones rebotan una vez.", bounce: true, damageMul: 1.2 },
  { id: "pulse-swarm", weapon: "pulse", name: "Enjambre", blurb: "+30% de cadencia a costa de algo de dano.", cadenceMul: 0.7, damageMul: 0.9 },
  { id: "grenade-cluster", weapon: "grenade", name: "Racimo", blurb: "La explosion cubre mucho mas terreno.", blastRadius: 3.6 },
  { id: "grenade-inferno", weapon: "grenade", name: "Termita", blurb: "La explosion deja Quemadura en lo que toca.", blastRadius: 3, rangeMul: 1.2 },
  { id: "electric-storm", weapon: "electric", name: "Tormenta", blurb: "+35% de alcance y +25% de dano al cono.", rangeMul: 1.35, damageMul: 1.25 },
  { id: "electric-overload", weapon: "electric", name: "Sobrecarga", blurb: "El rayo descarga mucho mas seguido.", cadenceMul: 0.75, damageMul: 1.1 },
  { id: "flame-inferno", weapon: "flame", name: "Horno", blurb: "+40% de dano: quema mas rapido de lo que cura.", damageMul: 1.4, rangeMul: 1.2 },
  { id: "flame-ash", weapon: "flame", name: "Ceniza", blurb: "Alcance mucho mayor a costa de algo de dano.", rangeMul: 1.4, damageMul: 0.95 },
] as const;

/** Nivel desde el que se ofrecen las Evoluciones. */
export const EVOLUTION_MIN_LEVEL = 3;

/**
 * Botin de Arena: los Creditos, las Celulas de Reparacion y las Capsulas Overdrive caen
 * como objetos fisicos, se atraen de cerca y se recogen al pisarlos. El multiplicador de la
 * Racha se cobra al RECOGER, no al matar: la cadena premia el riesgo de ir a buscarlo.
 */
export const LOOT = {
  coinsMin: 1,
  coinsMax: 3,
  /** Un Tanque suelta mas; una Elite, bastante mas. */
  tankCoinsMin: 4,
  tankCoinsMax: 7,
  eliteCoinsMin: 8,
  eliteCoinsMax: 13,
  /** Celula de Reparacion: mas probable si el Jugador esta malherido. */
  repairChance: 0.1,
  repairChanceHurt: 0.22,
  repairAmount: 15,
  /** Capsula Overdrive: rara, garantizada en Tanques y Elites. */
  overdriveChance: 0.03,
  overdriveTankChance: 0.35,
  overdriveDuration: 15,
  /** Con Overdrive activo el Arma dispara mas seguido y pega mas. */
  overdriveCadence: 0.65,
  overdriveDamage: 1.2,
  /** El iman arranca a esta distancia y vuela hacia el Jugador a esta velocidad. */
  magnetRadius: 3.75,
  magnetSpeed: 17.5,
  pickupRadius: 0.8,
  /** Segundos antes de desaparecer, y desde cuando parpadea. */
  lifetime: 20,
  blinkAt: 16,
  maxActive: 60,
  healChance: 0.15,
  healAmount: 10,
} as const;

/**
 * Constantes de integracion: offsets y tiempos que no son tuning de gameplay pero
 * tampoco pueden ser numeros sueltos dentro de la logica.
 */
export const RUNTIME = {
  /** Separacion del origen del disparo respecto del Jugador, para no nacer dentro de su collider. */
  spawnMargin: 0.08,
  /** Radio con el que se abre el Botin al caer: se ve que son varias piezas. */
  lootSpread: 0.35,
  /** Apertura del abanico de Triple Shot, en radianes. */
  tripleSpread: 0.14,
  /** Altura a la que viajan los proyectiles: se leen sobre el piso. */
  projectileHeight: 0.55,
  /** Duracion del fade de muerte de un enemigo. */
  deathFade: 0.3,
  /** Margen fuera del encuadre donde aparece un enemigo. */
  enemySpawnMargin: 2,
  /** Altura del centro de un enemigo al proyectarlo a pantalla. */
  enemyScreenHeight: 0.6,
  /** Distancia a la que se fija el punto de apuntado cuando manda el stick. */
  aimDistance: 12,
  /** Distancia del primer goteo: dentro del encuadre, para que se vea llegar. */
  visibleSpawnDistance: 10,
} as const;

/**
 * Ayudas de control: la parte que hace que el juego se sienta generoso sin jugar solo.
 * El iman mueve el punto de apuntado (nunca la trayectoria del proyectil) y solo puede
 * elegir entre enemigos vivos dentro del alcance del arma.
 */
export const CONTROLS = {
  /** Medio angulo del iman de reticula, en grados. */
  assistHalfAngleDegrees: 12,
  /** Margen sobre el alcance del arma, para cubrir el radio del Enemigo. */
  assistRadiusMargin: 0.6,
  /** Auto-fire encendido de fabrica: apuntar ya es la decision. */
  autoFireDefault: true,
  /** Durante estos primeros segundos el goteo aparece dentro del encuadre. */
  visibleSpawnWindow: 8,
} as const;

/** Estado elemental que un Arma deja sobre un Hostil. */
export type ElementKind = "burn" | "shock";

/**
 * Sinergias elementales. Lanzallamas aplica Quemadura, Electrico aplica Electrificado, y
 * los detonadores (Plasma, Pulse, Granada) cobran esa deuda: Combustion sobre un quemado,
 * Arco en Cadena sobre un electrificado. Los metros salen de la escala del Port (1 m ~ 24 px
 * del original); el dano, de la vida que ya tienen los Hostiles de aca.
 */
export const ELEMENTAL = {
  /** Quemadura: dura 3 s y pega un tick cada medio segundo. */
  burnDuration: 3,
  burnTickInterval: 0.5,
  burnTickDamage: 4,
  /** Electrificado: dura 2,5 s y todo lo que recibe pega un 20% mas. */
  shockDuration: 2.5,
  shockVulnerability: 1.2,
  /** Combustion: la detonacion de un quemado, en area. */
  combustionRadius: 2.3,
  combustionDamage: 22,
  combustionCooldown: 0.6,
  /** Arco en Cadena: desde un electrificado hacia los mas cercanos. */
  chainRadius: 6,
  chainTargets: 2,
  chainDamageRatio: 0.55,
  chainCooldown: 0.45,
} as const;

/**
 * Convivencia de los Hostiles entre si. El espacio que cada arquetipo guarda es en
 * metros, como todo lo jugable: el Tanque es un ariete y tolera el amontonamiento, el
 * Tirador pide aire para que su disparo se lea.
 */
export const STEERING = {
  chaserSpacing: 1.4,
  shooterSpacing: 2,
  tankSpacing: 0.7,
  /** Techo del empuje de separacion por segundo: un cerco no se autoexpulsa. */
  maxPushSpeed: 8,
} as const;

/** Objetivos de la primera Run: ensenar jugando, sin bloquear el bucle. */
export const TUTORIAL = {
  /** Metros que hay que moverse para dar por cumplido el primer objetivo. */
  moveDistance: 6,
  /** Bajas que pide el segundo. */
  kills: 3,
} as const;

/** Geometria de la reticula del apuntado. */
export const RETICLE = {
  /** Radio del anillo abierto, en metros. */
  radius: 0.62,
  thickness: 0.055,
  /** Escala del anillo cuando el iman engancha un objetivo. */
  lockedScale: 0.55,
  /** Velocidad de cierre y apertura, por segundo. */
  lerp: 14,
  /** Altura sobre el piso: se lee sin pelear con el z-buffer. */
  height: 0.07,
} as const;

export const LOOP = {
  /** Tope de delta por frame, para que un tab en segundo plano no teleporte nada. */
  maxDelta: 0.05,
} as const;

export const COLORS = {
  background: 0x0a0a0f,
  floor: 0x0d1016,
  grid: 0x1b2b36,
  gridMajor: 0x2b4d5e,
  border: 0x39e6ff,
  pillar: 0x1b4d63,
  pillarEdge: 0x39e6ff,
  player: 0x39e6ff,
  playerAccent: 0x19f0c8,
  bullet: 0xa9f7ff,
  coin: 0xffd700,
  fire: 0xff8a3d,
  explosion: 0xff3ec8,
  shield: 0x7be0ff,
  /** Reticula abierta, y cerrada cuando el iman engancha. */
  reticle: 0x9ff6ff,
  reticleLock: 0xffd166,
  /** Rayo del Arco en Cadena: el cian electrico del Electrico. */
  arc: 0x9fe8ff,
  /** Anillo de Elite: ambar, el unico color calido del campo. */
  elite: 0xffb03a,
  /** Botin de Arena: dorado los Creditos, verde la Reparacion, magenta el Overdrive. */
  gold: 0xffd23e,
  repair: 0x19f0c8,
  overdrive: 0xff3ec8,
} as const;
