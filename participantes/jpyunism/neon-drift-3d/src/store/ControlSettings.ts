import { CONTROLS, META } from "../core/Constants";

/** Ayudas de control que el jugador puede apagar, mas el estado del onboarding. */
export interface ControlOptions {
  autoFire: boolean;
  /** Iman de reticula sobre el Enemigo mas cercano. */
  aimAssist: boolean;
  /** Flechas de amenaza en el borde de la pantalla. */
  threatArrows: boolean;
  /** Sacudida de camara y hit-stop: se apagan juntos, como en el original. */
  screenShake: boolean;
  /** La primera Run con objetivos ya se mostro. */
  tutorialDone: boolean;
  /** El jugador cerro los chips de teclas. */
  hintsDismissed: boolean;
  /** Runs arrancadas: los chips se muestran solo en las primeras. */
  runs: number;
}

/** Cuantas Runs muestran los chips de teclas antes de callarse solos. */
const HINTS_RUNS = 3;

const STORAGE_KEY = META.storageKey + ":controls";

/**
 * El sistema pide menos movimiento: la sacudida y el hit-stop arrancan apagados.
 * Se consulta una sola vez, al construir: cambiarlo en caliente es un ajuste, no esto.
 */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Estado de fabrica: las ayudas prendidas, porque el juego se juzga en el primer minuto. */
function defaults(): ControlOptions {
  return {
    autoFire: CONTROLS.autoFireDefault,
    aimAssist: true,
    threatArrows: true,
    screenShake: !prefersReducedMotion(),
    tutorialDone: false,
    hintsDismissed: false,
    runs: 0,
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
function sanitize(value: unknown): ControlOptions {
  const options = defaults();
  if (typeof value !== "object" || value === null) return options;
  const record = value as Record<string, unknown>;
  for (const key of [
    "autoFire",
    "aimAssist",
    "threatArrows",
    "screenShake",
    "tutorialDone",
    "hintsDismissed",
  ] as const) {
    const raw = record[key];
    if (typeof raw === "boolean") options[key] = raw;
  }
  const runs = record["runs"];
  if (typeof runs === "number" && Number.isFinite(runs)) options.runs = Math.max(0, Math.floor(runs));
  return options;
}

/**
 * Ajustes de control persistidos: auto-fire, asistencia de apuntado, flechas de amenaza y
 * el estado del onboarding. Sin esto, apagar una ayuda duraria hasta el proximo F5 y el
 * tutorial volveria a aparecer en cada sesion.
 */
export class ControlSettings {
  private data: ControlOptions;

  constructor() {
    let stored: unknown = null;
    try {
      const raw = browserStorage()?.getItem(STORAGE_KEY);
      stored = raw === null || raw === undefined ? null : JSON.parse(raw);
    } catch {
      stored = null;
    }
    this.data = sanitize(stored);
  }

  get current(): Readonly<ControlOptions> {
    return this.data;
  }

  set<K extends keyof ControlOptions>(key: K, value: ControlOptions[K]): void {
    this.data[key] = value;
    this.persist();
  }

  /** Cuenta una Run: los chips de teclas se muestran solo en las primeras. */
  countRun(): void {
    this.set("runs", this.data.runs + 1);
  }

  /** Primeras Runs y sin cerrar: hay algo que ensenar. */
  get showHints(): boolean {
    return !this.data.hintsDismissed && this.data.runs <= HINTS_RUNS;
  }

  private persist(): void {
    try {
      browserStorage()?.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* Sin storage el ajuste dura la sesion: no es motivo para romper el juego. */
    }
  }
}
