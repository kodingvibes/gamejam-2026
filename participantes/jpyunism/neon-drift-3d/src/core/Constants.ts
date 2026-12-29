/**
 * Fuente unica de tuning del Port. Escala metrica: 1 unidad = 1 metro.
 * Ningun valor de gameplay vive fuera de este archivo.
 *
 * Factor de escala contra el original 2D: su cuerpo de Jugador mide 24 px y aca 1 m
 * de diametro, asi que 1 m = 24 px (1 px = 0.0417 m). Las velocidades en px/s se
 * convierten dividiendo por 24, y los rangos y radios lo mismo. Los HP no escalan.
 *
 * Ojo: el dano por golpe NO se copia del original (que va de 4 a 58 por disparo). El
 * catalogo se balancea por presupuesto de poder: cada Arma gana un escenario y pierde
 * otro, y la banda que lo vigila esta en docs/balance-de-armas.md y en weapons/dps.ts.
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
    /** Arma de referencia: gana la distancia, pierde contra los grupos. */
    damage: 18,
    cooldown: 0.3,
    range: 16.7,
    speed: 20.8,
    radius: 0.22,
    color: 0x40e0ff,
    blurb: "Un projectile recto, equilibrado.",
  },
  pulse: {
    name: "Pulse",
    damage: 5.5,
    cooldown: 0.14,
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
    damage: 55,
    cooldown: 1.2,
    range: 12.5,
    speed: 14.6,
    radius: 0.28,
    color: 0xff3ec8,
    /** Radio de la explosion: 60 px del original. */
    blastRadius: 2.5,
    /**
     * Fusible: si no toca nada, explota igual. Tiene que cubrir el vuelo entero
     * (12,5 m / 14,6 m/s = 0,856 s) o la granada revienta antes de su alcance, que es
     * lo que pasaba con 0,5 s: estallaba a 7,3 m de los 12,5 m que promete la tarjeta.
     */
    fuse: 0.9,
    blurb: "Explosion en area, cadencia lenta.",
  },
  electric: {
    name: "Electric",
    damage: 3.5,
    cooldown: 0.07,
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
    damage: 18,
    cooldown: 0.65,
    range: 10.4,
    speed: 12.5,
    radius: 0.3,
    color: 0xff8a3d,
    /** Al agotar el alcance deja una zona de fuego: 40 px de radio, 2,5 s. */
    zoneRadius: 2,
    zoneDuration: 2.5,
    zoneTickDamage: 7.2,
    zoneTickInterval: 0.5,
    /** La Quemadura pega este porcentaje del golpe que la enciende. */
    burnShare: 0.3,
    blurb: "Chorro corto que deja una zona de fuego.",
  },
} as const;

export type WeaponId = keyof typeof WEAPONS;

/** Orden de las tarjetas del menu y de las armas equipables. */
export const WEAPON_ORDER: readonly WeaponId[] = ["plasma", "pulse", "grenade", "electric", "flame"];

/** Loadout cuando nada mas lo define: el mismo default que el original. */
export const DEFAULT_LOADOUT: readonly [WeaponId, WeaponId] = ["plasma", "pulse"];

/**
 * Catalogo de Mejoras Permanentes: las doce del original (ADR 0019). Duran la Run, se
 * acumulan por rangos y cada una tiene tope. Los numeros son los del original a escala,
 * salvo el iman, que va en metros porque el Port mide en metros.
 */
export const RUNBUILD = [
  {
    id: "kinetic-amp",
    name: "Amplificador Cinetico",
    blurb: "+18% de dano de las Armas por rango.",
    maxRank: 3,
    damageMul: 1.18,
  },
  {
    id: "cadence-servos",
    name: "Servos de Cadencia",
    blurb: "-14% de enfriamiento de las Armas por rango.",
    maxRank: 3,
    cadenceMul: 0.86,
  },
  {
    id: "neon-thrusters",
    name: "Propulsores Neon",
    blurb: "+12% de velocidad de movimiento por rango.",
    maxRank: 3,
    speedMul: 1.12,
  },
  {
    id: "aegis-capacitor",
    name: "Condensador Aegis",
    blurb: "+30 de Escudo maximo y +20% de recarga por rango.",
    maxRank: 3,
    shieldBonus: 30,
    regenMul: 0.8,
  },
  {
    id: "magnet-field",
    name: "Campo Magnetico",
    blurb: "+2,3 m de iman y +15% de valor de Creditos por rango.",
    maxRank: 2,
    magnetBonus: 2.3,
    creditsMul: 1.15,
  },
  {
    id: "vector-bounce",
    name: "Rebote Vectorial",
    blurb: "+1 rebote por Proyectil y por rango.",
    maxRank: 2,
    bounce: 1,
  },
  {
    id: "piercing-core",
    name: "Nucleo Perforante",
    blurb: "+1 perforacion por Proyectil y por rango.",
    maxRank: 2,
    pierce: 1,
  },
  {
    id: "split-prism",
    name: "Prisma de Disparo",
    blurb: "+2 Proyectiles laterales por disparo.",
    maxRank: 1,
    sideShots: 2,
  },
  {
    id: "chain-detonation",
    name: "Reaccion en Cadena",
    blurb: "Un Hostil que muere estalla: 2 m y 14 de dano.",
    maxRank: 1,
    deathBlastRadius: 2,
    deathBlastDamage: 14,
  },
  {
    id: "phase-wake",
    name: "Estela de Fase",
    blurb: "La Esquiva deja tres nodos electricos que Electrifican.",
    maxRank: 1,
    phaseWake: 3,
  },
  {
    id: "swap-turbine",
    name: "Turbina de Relevo",
    blurb: "Relevar devuelve 10 de Escudo y -25% del cooldown de la Esquiva.",
    maxRank: 2,
    swapShield: 10,
    swapDriftMul: 0.75,
  },
  {
    id: "elemental-catalyst",
    name: "Catalizador Elemental",
    blurb: "+35% de Combustion y +1 objetivo de Arco en Cadena.",
    maxRank: 1,
    catalyst: 1,
  },
] as const;

export type PowerUpId = (typeof RUNBUILD)[number]["id"];

export const LEVELUP = {
  /** Bajas para el primer level-up: 8 en el original. */
  firstKills: 8,
  /** Cada nivel pide 4 bajas mas. */
  plusKills: 4,
  /** Opciones ofrecidas por nivel. */
  choices: 3,
} as const;


/**
 * Ritmo de la partida. El Port mantiene el espiritu del original (goteo continuo
 * mas una horda periodica) pero spawnea por distancia al Jugador y escala las stats
 * de verdad: el multiplicador del original se calculaba y nunca se usaba.
 */
export const WAVES = {
  /** La primera horda llega mas tarde que las siguientes: tiempo para aprender. */
  firstHordeDelay: 32,
  hordeEvery: 20,
  hordeWindow: 10,
  hordeMin: 9,
  hordeMax: 14,
  dripMin: 2.4,
  dripMax: 1.1,
  /** Oleada en la que el goteo llega a su ritmo minimo. */
  dripRampWaves: 6,
  /** Chaser 60% / Shooter 40% en el goteo. */
  chaserShare: 0.6,
  /**
   * Vida: compuesta por Oleada. Es la palanca que se siente como cada vez cuesta mas
   * matar. El tope existe para que la Run no se vuelva un muro a mano.
   */
  hpGrowth: 0.1,
  hpCap: 6,
  /**
   * Dano: lineal y mas suave que la vida. Si creciera igual, el golpe que antes costaba
   * medio Escudo pasaria a matar de una y la dificultad dejaria de ser jugable.
   */
  damageGrowth: 0.08,
  /**
   * La velocidad tambien escala, mas despacio y desde mas tarde: un Chaser que acelera
   * desde la Oleada 1 deja de ser esquivable. El tope existe por lo mismo.
   */
  speedGrowth: 0.02,
  speedGrowthFromWave: 4,
  speedCap: 1.2,
  /** A partir de esta oleada la horda suma un Tank extra. */
  extraTankFromWave: 4,
  /** Segundos entre dos apariciones de la cola de spawn. */
  spawnInterval: 0.4,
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
  /** Desde esta Oleada la Horda encabeza con dos: el pico tambien escala. */
  secondFromWave: 7,
  /** Vida y dano extra sobre el arquetipo base: el jefe de la Horda tiene que pesar. */
  hpMul: 3.2,
  damageMul: 1.7,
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

/**
 * Empuje de los golpes, en metros por segundo. Sale del original a escala (70-180 px/s
 * sobre 24 px por metro) y decae solo: sin decaimiento dos tiros seguidos son un
 * teletransporte.
 */
export const KNOCKBACK = {
  plasma: 2.9,
  pulse: 1.9,
  grenade: 7.5,
  electric: 0.75,
  flame: 1.25,
  /** El Tanque es un ariete: casi no se deja correr. */
  tankResistance: 0.35,
  /** Constante de tiempo del decaimiento, en segundos. */
  decay: 0.08,
} as const;

/**
 * Hit-stop: congela el bucle un instante al cobrar un golpe grande. Es lo que hace que
 * un Tanque muriendo se sienta y no solo se vea. Cooldown propio para que una Horda
 * entera no deje el juego en camara lenta.
 */
export const HITSTOP = {
  duration: 0.03,
  cooldown: 0.22,
} as const;

/**
 * Sacudida de camara: cuanto se aparta el encuadre y por cuanto tiempo. El original
 * usaba 80 ms al recibir dano y 140 ms al morir un Tanque o una Elite; los metros de
 * aca estan elegidos para leerse sin marear.
 */
export const SHAKE = {
  hurtDuration: 0.08,
  hurtMagnitude: 0.12,
  heavyDuration: 0.14,
  heavyMagnitude: 0.26,
} as const;

/**
 * Rebote dirigido: un Proyectil con rebotes que va a morir contra la cobertura busca
 * antes a un Hostil vivo con Linea de Vision. Es lo que hace que el rebote sea punteria
 * y no decorado.
 */
export const REBOUND = {
  /** Radio de busqueda del objetivo, 220 px del original. */
  seekRadius: 9.2,
} as const;

/** Estela de Fase: los nodos electricos que deja la Esquiva. */
export const PHASE_WAKE = {
  duration: 1.4,
  radius: 1.2,
  /** Separacion entre nodos sobre el camino de la Esquiva. */
  spacing: 1.2,
} as const;

/** Las cuatro Capsulas Overdrive del original: cada una cambia el Run a su manera. */
export type OverdriveKind = "cadence" | "triple" | "aegis" | "magnet";
export const OVERDRIVE_KINDS: readonly OverdriveKind[] = ["cadence", "triple", "aegis", "magnet"];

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
  /** Tope de Hostiles vivos: mas alto para que las Hordas nuevas no se frenen solas. */
  maxEnemies: 56,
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
  /** Diametro del boton de cambio de Arma: el pulgar derecho tiene que acertarle sin mirar. */
  swapDiameter: 64,
} as const;

/**
 * Interfaz. Debajo de este ancho el HUD se arma compacto aunque no haya dedo: una
 * ventana angosta rompe igual que un telefono, y el armado es otro, no un estilo.
 */
export const HUD = {
  compactMaxWidth: 720,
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
  /** Propiedades de proyectil que la Evolucion regala, como presupuesto. */
  pierce?: number;
  bounce?: number;
  blastRadius?: number;
  rangeMul?: number;
}

/**
 * Las diez Evoluciones de Arma: dos por Arma, exclusivas del Loadout equipado.
 * No son Mejoras de Nivel: no se apilan ni se repiten, cambian el Arma para el resto
 * de la Run y por eso se ofrecen desde el tramo medio-temprano.
 */
export const EVOLUTIONS: readonly WeaponEvolution[] = [
  { id: "plasma-lance", weapon: "plasma", name: "Lanza de Fase", blurb: "+40% de dano y el disparo atraviesa Hostiles.", damageMul: 1.4, pierce: 1 },
  { id: "plasma-burst", weapon: "plasma", name: "Nucleo Inestable", blurb: "El disparo estalla en area al impactar.", blastRadius: 1.8, damageMul: 0.85 },
  { id: "pulse-ricochet", weapon: "pulse", name: "Rebote Tactico", blurb: "Los perdigones rebotan una vez y pegan algo mas.", bounce: 1, damageMul: 1.05, cadenceMul: 1.15 },
  { id: "pulse-swarm", weapon: "pulse", name: "Enjambre", blurb: "+15% de cadencia a costa de algo de dano.", cadenceMul: 0.85, damageMul: 0.75 },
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
  /** Radio en el que dos Creditos se fusionan: 36 px del original. */
  mergeRadius: 1.5,
  /** Velocidad del Pulso Iman, que arrastra todo el Botin de una vez. */
  magnetPulseSpeed: 30,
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
  /** Cono del Auto-fire en las Armas de cono y de area: ahi manda la forma del Arma. */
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
 * Forma del dano en area. El epicentro pega integro y el borde conserva `falloffFloor`:
 * sin esto el area es un interruptor y el borde vale lo mismo que el centro.
 */
export const AREA = {
  falloffFloor: 0.4,
} as const;

/**
 * Contrato del balance, lo que el Gate vigila y lo que la Armeria publica. Cada Arma declara
 * un techo por Hostil en el escenario que gana y el catalogo entero se queda dentro del
 * abanico: ni un DPS parejo (que mata la identidad) ni la loteria de antes.
 */
export const BUDGET = {
  perTargetCeiling: 120,
  spreadMin: 2,
  spreadMax: 3,
} as const;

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
  /** Tick por defecto; el Arma que enciende la Quemadura puede declarar el suyo. */
  burnTickDamage: 4,
  burnShare: 0.3,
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

/** Geometria y contraste de la reticula del apuntado. */
export const RETICLE = {
  /** Radio del anillo abierto, en metros. */
  radius: 0.8,
  /** Grosor del anillo: mas grueso se lee contra el piso y contra la silueta del Hostil. */
  thickness: 0.09,
  /** Separacion del halo exterior, que le da cuerpo sin agrandar el anillo. */
  haloGap: 0.09,
  /** Largo y ancho de las cuatro marcas de los ejes, en metros. */
  tickLength: 0.18,
  tickWidth: 0.07,
  /** Respaldo oscuro bajo el anillo: el contraste que el brillo aditivo no da sobre un casco. */
  backingOpacity: 0.5,
  /** Altura sobre el piso: se lee sin pelear con el z-buffer. */
  height: 0.07,
  /** Opacidad del anillo abierto y del enganchado. */
  idleOpacity: 0.85,
  lockedOpacity: 1,
  /** El halo va mas tenue: es el brillo, no la linea. */
  haloOpacity: 0.4,
  /** Dibujada arriba de todo: ni el piso, ni el Hostil, ni una explosion la tapan. */
  renderOrder: 20,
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

/**
 * Icono del Arma. El PNG lo produce Blender y `art/blender/export.py` es quien decide el
 * encuadre y la luz; aca quedan solo los numeros de la composicion que hace el juego.
 */
export const WEAPON_ART = {
  /** Lado del icono compuesto, en pixeles. Sirve al HUD (30 px) y a las cartas (58 px). */
  iconSize: 256,
  /** Halo del color del Arma bajo el prop: ata el icono al color del catalogo. */
  glowAlpha: 0.16,
  /** Radio del halo como fraccion del lado del icono. */
  glowRadius: 0.62,
} as const;
