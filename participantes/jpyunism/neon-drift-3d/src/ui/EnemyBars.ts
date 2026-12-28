import { el } from "./dom";

/**
 * Barras de vida flotantes sobre los Hostiles heridos. Reciben COORDENADAS DE
 * PANTALLA (el integrador proyecta el ancla del Hostil) y no conocen el juego:
 * como el resto de la interfaz son DOM (ADR 0007).
 *
 * Los nodos se reusan por id: una barra que sigue viva solo se mueve, nunca se
 * recrea. El pool es fijo, asi que durante la Run no se crea ni un nodo de mas.
 */

/** Barras simultaneas. Las extra se ignoran: mas de cuatro son ruido. */
const MAX_BARS = 4;

/** Medidas de la barra, en pixeles CSS. */
const BAR_WIDTH = 34;
const BAR_HEIGHT = 4;

/** Separacion entre el ancla del Hostil y la barra. */
const BAR_GAP = 12;

/** Fondo casi negro: la barra se lee sobre cualquier piso de la Arena. */
const BAR_BACK = "rgba(6, 8, 12, 0.78)";

/** Ambar: el color calido del campo es el de las Elites y el del dano (ver ui.css). */
const BAR_FILL = "#ffb03a";

/** Una barra de vida flotante: coordenadas de pantalla en pixeles CSS. */
export interface EnemyBarEntry {
  id: number;
  x: number;
  y: number;
  fraction: number;
}

/** Una barra viva. `id` es null cuando el nodo esta libre. */
interface BarSlot {
  root: HTMLElement;
  fill: HTMLElement;
  id: number | null;
  used: boolean;
  attached: boolean;
  x: number;
  y: number;
  width: number;
}

/** Redondeo a una decima: un Hostil quieto no escribe el DOM. */
function round10(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Fraccion 0..1 tolerante a basura: una vida rara no rompe el ancho. */
function clamp01(value: number): number {
  if (!(value > 0)) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Barras de vida flotantes: una por Hostil herido, como mucho MAX_BARS.
 *
 * - `set(entries)` recibe coordenadas de pantalla en pixeles CSS y reusa el
 *   nodo de cada `id`; llamarlo cada frame es barato y no crea DOM.
 * - Las entradas con id ya visible no gastan ranura nueva: el tope es de barras
 *   distintas, no de entradas.
 * - `clear()` suelta todo (Pausa, Game Over, reinicio).
 *
 * El contenedor tiene que ser una capa posicionada (fixed o absolute) que ya
 * cubra el area de juego: las barras se colocan absolutas contra ella.
 */
export class EnemyBars {
  private readonly container: HTMLElement;
  private readonly slots: BarSlot[] = [];
  private readonly byId = new Map<number, BarSlot>();
  private activeCount = 0;

  constructor(container: HTMLElement) {
    this.container = container;

    for (let index = 0; index < MAX_BARS; index += 1) {
      const root = el("div", "enemy-bar");
      root.style.position = "absolute";
      root.style.left = "0";
      root.style.top = "0";
      root.style.width = BAR_WIDTH + "px";
      root.style.height = BAR_HEIGHT + "px";
      // Sin bordes redondeados a proposito: la barra es un rectangulo duro.
      root.style.borderRadius = "0";
      root.style.border = "none";
      root.style.overflow = "hidden";
      root.style.background = BAR_BACK;
      root.style.boxShadow = "0 1px 3px rgba(0, 0, 0, 0.6)";
      root.style.pointerEvents = "none";
      root.style.willChange = "transform";
      root.style.margin = "0";
      root.style.padding = "0";
      root.hidden = true;

      const fill = el("div", "enemy-bar-fill");
      fill.style.position = "absolute";
      fill.style.left = "0";
      fill.style.top = "0";
      fill.style.width = "0";
      fill.style.height = BAR_HEIGHT + "px";
      fill.style.borderRadius = "0";
      fill.style.background = BAR_FILL;
      fill.style.boxShadow = "0 0 6px rgba(255, 176, 58, 0.55)";
      root.append(fill);

      this.slots.push({
        root,
        fill,
        id: null,
        used: false,
        attached: false,
        x: Number.NaN,
        y: Number.NaN,
        width: Number.NaN,
      });
    }
  }

  /** Barras visibles ahora mismo (0..MAX_BARS). */
  get active(): number {
    return this.activeCount;
  }

  /**
   * Dibuja el juego de barras de este frame. Las entradas de id ya visible
   * reusan su nodo; las nuevas toman una ranura libre. Lo que sobra del tope se
   * ignora y lo que no vino en la lista se suelta.
   */
  set(entries: EnemyBarEntry[]): void {
    for (const slot of this.slots) slot.used = false;

    let taken = 0;
    for (const entry of entries) {
      if (taken >= MAX_BARS) break;
      if (
        !Number.isFinite(entry.id) ||
        !Number.isFinite(entry.x) ||
        !Number.isFinite(entry.y) ||
        !Number.isFinite(entry.fraction)
      ) {
        continue;
      }

      const slot = this.claim(entry.id);
      if (slot === null) continue;
      slot.used = true;
      taken += 1;
      this.place(slot, entry.x, entry.y, entry.fraction);
    }

    for (const slot of this.slots) {
      if (!slot.used) this.release(slot);
    }
    this.activeCount = taken;
  }

  /** Suelta todas las barras. */
  clear(): void {
    for (const slot of this.slots) this.release(slot);
    this.activeCount = 0;
  }

  /** Nodo del id si ya estaba, si no una ranura libre (o una que se fue este frame). */
  private claim(id: number): BarSlot | null {
    const existing = this.byId.get(id);
    if (existing !== undefined) return existing;

    let free: BarSlot | null = null;
    for (const slot of this.slots) {
      if (slot.id === null) {
        free = slot;
        break;
      }
    }
    if (free === null) {
      // Todas ocupadas: se roba la que ya no estaba en la lista de este frame.
      for (const slot of this.slots) {
        if (!slot.used) {
          free = slot;
          break;
        }
      }
    }
    if (free === null) return null;

    this.release(free);
    free.id = id;
    this.byId.set(id, free);
    free.used = true;
    if (!free.attached) {
      this.container.appendChild(free.root);
      free.attached = true;
    }
    free.root.hidden = false;
    return free;
  }

  /** Devuelve el nodo al pool: sale del contenedor y pierde su id. */
  private release(slot: BarSlot): void {
    if (slot.id !== null) this.byId.delete(slot.id);
    slot.id = null;
    slot.used = false;
    slot.x = Number.NaN;
    slot.y = Number.NaN;
    slot.width = Number.NaN;
    if (slot.attached) {
      slot.root.remove();
      slot.attached = false;
    }
    slot.root.hidden = true;
  }

  /** Coloca la barra sobre el ancla y ajusta el relleno, sin escribir de mas. */
  private place(slot: BarSlot, screenX: number, screenY: number, fraction: number): void {
    const x = round10(screenX);
    const y = round10(screenY - BAR_GAP);

    if (slot.x !== x || slot.y !== y) {
      slot.x = x;
      slot.y = y;
      // -100% deja el borde inferior de la barra en el ancla corrida por BAR_GAP.
      slot.root.style.transform =
        "translate(-50%, -100%) translate(" + x + "px, " + y + "px)";
    }

    const width = round10(clamp01(fraction) * BAR_WIDTH);
    if (slot.width !== width) {
      slot.width = width;
      slot.fill.style.width = width + "px";
    }
  }
}
