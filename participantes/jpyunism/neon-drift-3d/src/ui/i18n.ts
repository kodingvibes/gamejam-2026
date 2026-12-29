/**
 * Idiomas del Port: catalogo de cadenas en espanol neutro e ingles, con la preferencia
 * persistida. El sistema no sabe dibujar nada: expone el idioma activo, traduce claves y
 * avisa a quien escuche. Las Pantallas que lo consumen se re-renderizan solas.
 *
 * Reglas del contrato:
 * - `t` nunca lanza. Si falta la clave en el idioma activo cae al espanol y, si tampoco
 *   esta, devuelve la clave: una cadena sin traducir se ve, no rompe la pantalla.
 * - La interpolacion es `{nombre}`; un parametro que no llega deja el marcador visible,
 *   que es la misma senal de arriba.
 * - `localStorage` bloqueado (modo privado, cuota) no es un error: el idioma dura la
 *   sesion y nada mas.
 */
import { META } from "../core/Constants";

export type Lang = "es" | "en";

/** Los idiomas soportados, en el orden en que se muestran los botones. */
export const LANGS: readonly Lang[] = ["es", "en"];

/** Misma raiz que el resto del Progreso persistido, con el idioma al final. */
const STORAGE_KEY = META.storageKey + ":lang";

/**
 * Catalogo: las claves son estables y planas (con punto por pantalla) porque el Gate y las
 * Pantallas las leen como texto. El espanol es la referencia: si una clave existe en `ES`
 * y no en `EN`, el tipo no compila.
 */
const ES = {
  // Menu
  "menu.subtitle": "Armería orbital",
  "menu.hint": "Eliges con 1–5 · enfocas con ← → · Enter arranca",
  "menu.demo.title": "Demo de Arma",
  "menu.demo.body": "Enfoca un Arma para verla disparar contra los drones.",
  "menu.stat.damage": "Daño",
  "menu.stat.cadence": "Cadencia",
  "menu.stat.range": "Alcance",
  "menu.stat.power": "Poder",
  "menu.role.equilibrio": "Rol · equilibrio",
  "menu.role.precision": "Rol · precisión",
  "menu.role.area": "Rol · área",
  "menu.role.control": "Rol · control",
  "menu.role.rafaga": "Rol · ráfaga",
  "menu.evolution.locked": "Evolución bloqueada · se ofrece desde el nivel 3",
  "menu.slot.a": "Slot A",
  "menu.slot.b": "Slot B",
  "menu.slot.active": "activo",
  "menu.equip": "Equipar en {slot}",
  "menu.equipped": "Equipada",
  "menu.actions.settings": "Ajustes",
  "menu.actions.shop": "Tienda",
  "menu.actions.start": "Arrancar",
  "menu.coins": "Monedas",
  "menu.records": "Récords",
  "menu.records.bestWave": "Mejor oleada",
  "menu.records.time": "Tiempo",
  "menu.records.runs": "Partidas",
  "menu.focused": "Arma enfocada · {index} de {total}",
  "menu.weapon.one": "Arma",
  "menu.audio.locked": "Toca para activar el sonido",
  "menu.weapon.plasma.blurb": "Un proyectil recto, equilibrado.",
  "menu.weapon.pulse.blurb": "Tres perlas por disparo: premia la puntería fina.",
  "menu.weapon.grenade.blurb": "Explosión en área, cadencia lenta.",
  "menu.weapon.electric.blurb": "Rayo instantáneo en cono: castiga a los que se agrupan.",
  "menu.weapon.flame.blurb": "Chorro corto que deja una zona de fuego.",
  // Ajustes
  "settings.lang": "Idioma",
  "settings.lang.hint": "Cambia la copia del Menú y de Ajustes sin recargar.",
  "settings.lang.es": "Español",
  "settings.lang.en": "Inglés",
} as const;

/** Las claves validas del catalogo. `t` acepta cualquier cadena, esto es para el editor. */
export type TextKey = keyof typeof ES;

const EN: Readonly<Record<TextKey, string>> = {
  // Menu
  "menu.subtitle": "Orbital armory",
  "menu.hint": "Pick with 1–5 · focus with ← → · Enter starts",
  "menu.demo.title": "Weapon demo",
  "menu.demo.body": "Focus a weapon to watch it fire at the drones.",
  "menu.stat.damage": "Damage",
  "menu.stat.cadence": "Cadence",
  "menu.stat.range": "Range",
  "menu.stat.power": "Power",
  "menu.role.equilibrio": "Role · balance",
  "menu.role.precision": "Role · precision",
  "menu.role.area": "Role · area",
  "menu.role.control": "Role · control",
  "menu.role.rafaga": "Role · burst",
  "menu.evolution.locked": "Evolution locked · offered from level 3",
  "menu.slot.a": "Slot A",
  "menu.slot.b": "Slot B",
  "menu.slot.active": "active",
  "menu.equip": "Equip to {slot}",
  "menu.equipped": "Equipped",
  "menu.actions.settings": "Settings",
  "menu.actions.shop": "Shop",
  "menu.actions.start": "Start",
  "menu.coins": "Coins",
  "menu.records": "Records",
  "menu.records.bestWave": "Best wave",
  "menu.records.time": "Time",
  "menu.records.runs": "Runs",
  "menu.focused": "Focused weapon · {index} of {total}",
  "menu.weapon.one": "Weapon",
  "menu.audio.locked": "Tap to turn sound on",
  "menu.weapon.plasma.blurb": "A straight, balanced projectile.",
  "menu.weapon.pulse.blurb": "Three pellets per shot: it rewards fine aim.",
  "menu.weapon.grenade.blurb": "Area explosion, slow cadence.",
  "menu.weapon.electric.blurb": "Instant cone beam: it punishes anyone who groups up.",
  "menu.weapon.flame.blurb": "Short jet that leaves a fire zone.",
  // Ajustes
  "settings.lang": "Language",
  "settings.lang.hint": "Switches the Menu and Settings copy without reloading.",
  "settings.lang.es": "Spanish",
  "settings.lang.en": "English",
};

const CATALOGUES: Readonly<Record<Lang, Readonly<Record<string, string>>>> = { es: ES, en: EN };

/** El espanol es la red: sin el, una clave faltante seria una clave rota. */
const FALLBACK: Readonly<Record<string, string>> = ES;

/** Idioma ya resuelto: se calcula la primera vez que alguien pregunta. */
let current: Lang | null = null;

const listeners = new Set<(lang: Lang) => void>();

function isLang(value: unknown): value is Lang {
  return value === "es" || value === "en";
}

/** localStorage, o null si el navegador lo bloquea (modo privado, cuota). */
function browserStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function storedLang(): Lang | null {
  try {
    const raw = browserStorage()?.getItem(STORAGE_KEY);
    return isLang(raw) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Idioma del navegador: solo distingue ingles del resto. Un `es-AR` y un `pt-BR` caen los
 * dos en espanol, que es el unico otro catalogo que hay.
 */
function browserLang(): Lang {
  if (typeof navigator === "undefined") return "es";
  const declared = navigator.language ?? "";
  const first = navigator.languages?.[0] ?? "";
  return (declared || first).toLowerCase().startsWith("en") ? "en" : "es";
}

/** El documento declara el idioma para lectores de pantalla y correctores. */
function applyDocumentLang(lang: Lang): void {
  if (typeof document === "undefined") return;
  if (document.documentElement.lang !== lang) document.documentElement.lang = lang;
}

/** Idioma activo: el persistido; si no hay, el del navegador; si no, espanol. */
export function getLang(): Lang {
  if (current === null) {
    current = storedLang() ?? browserLang();
    applyDocumentLang(current);
  }
  return current;
}

/**
 * Cambia el idioma activo y lo persiste. Avisa solo cuando cambia de verdad: un boton que
 * ya estaba elegido no tiene por que re-renderizar la pantalla.
 */
export function setLang(lang: Lang): void {
  if (!isLang(lang)) return;
  const changed = getLang() !== lang;
  current = lang;
  try {
    browserStorage()?.setItem(STORAGE_KEY, lang);
  } catch {
    /* Sin storage el idioma dura la sesion: no es motivo para romper el juego. */
  }
  applyDocumentLang(lang);
  if (!changed) return;
  // Una copia de los listeners: una Pantalla puede desuscribirse dentro del callback.
  for (const listener of [...listeners]) {
    try {
      listener(lang);
    } catch {
      /* Un suscriptor roto no deja a los demas sin cambio de idioma. */
    }
  }
}

/**
 * Traduce una clave con interpolacion `{nombre}`. Nunca lanza: si la clave falta en el
 * idioma activo cae al espanol y, si tampoco esta, devuelve la clave.
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const catalogue = CATALOGUES[getLang()];
  const template = catalogue[key] ?? FALLBACK[key] ?? key;
  if (params === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (marker, name: string) => {
    const value = params[name];
    return value === undefined ? marker : String(value);
  });
}

/**
 * Se suscribe a los cambios de idioma y devuelve la baja. Es lo que usan las Pantallas
 * para re-renderizar su copia sin recargar.
 */
export function onLangChange(callback: (lang: Lang) => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
