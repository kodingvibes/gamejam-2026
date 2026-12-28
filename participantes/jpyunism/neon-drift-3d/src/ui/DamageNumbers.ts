import { el } from "./dom";

/**
 * Numeros de dano flotantes: la unica confirmacion de un impacto que tiene el
 * jugador. Reciben COORDENADAS DE PANTALLA (el integrador proyecta el punto del
 * mundo) y no saben nada de three ni del juego, como el resto de la interfaz
 * (ADR 0007: la interfaz es DOM).
 *
 * El pool se construye una vez en el constructor y no crece nunca: durante la
 * Run no se crea ni un nodo. Las etiquetas se reciclan, no se destruyen.
 */

/** Etiquetas vivas a la vez. Sin tope, el disparo sostenido llena el DOM. */
const MAX_LABELS = 8;

/** Vida de una etiqueta: lo que tarda en subir y desvanecerse del todo. */
const LIFE_SECONDS = 0.8;

/** Velocidad de subida, en pixeles CSS por segundo. */
const RISE_SPEED = 46;

/** Deriva horizontal: un numero que solo sube parece clavado a la grilla. */
const DRIFT_SPEED = 14;

/** Desde esta fraccion de su vida la etiqueta empieza a desvanecerse. */
const FADE_START = 0.45;

/** Escala de entrada: el numero nace grande y se acomoda en su tamano final. */
const POP_SCALE = 0.28;

/** Segundos que dura el golpe de escala de entrada. */
const POP_SECONDS = 0.18;

/** Techo del paso: un frame largo no teletransporta los numeros fuera de cuadro. */
const MAX_STEP = 0.1;

/** Una etiqueta del pool con lo ultimo escrito, para no tocar el DOM al pedo. */
interface LabelSlot {
  node: HTMLElement;
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  drift: number;
  lastX: number;
  lastY: number;
  lastScale: number;
  lastOpacity: number;
}

/** Redondeo a una decima: un frame quieto no escribe el DOM. */
function round10(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Escribe el estilo que no cambia: se arma una sola vez por nodo. */
function styleLabel(node: HTMLElement): void {
  node.style.position = "absolute";
  node.style.left = "0";
  node.style.top = "0";
  node.style.margin = "0";
  node.style.padding = "0";
  node.style.pointerEvents = "none";
  node.style.willChange = "transform, opacity";
  // Toma la tipografia y el color de ui.css cuando esa hoja esta cargada.
  node.style.fontFamily = 'var(--nd-font, "JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace)';
  node.style.fontSize = "15px";
  node.style.fontWeight = "700";
  node.style.lineHeight = "1";
  node.style.letterSpacing = "0.02em";
  node.style.whiteSpace = "nowrap";
  node.style.userSelect = "none";
  node.style.color = "var(--nd-ink, #e8fbff)";
  // Sombra doble: una negra que despega el texto del piso y un halo cian del juego.
  node.style.textShadow =
    "0 0 6px rgba(0, 0, 0, 0.95), 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 14px rgba(57, 230, 255, 0.55)";
}

/**
 * Numeros de dano: etiquetas que se reciclan sobre un pool fijo de MAX_LABELS.
 *
 * - `spawn(x, y, text)` recibe coordenadas de pantalla en pixeles CSS.
 * - `update(dt)` recibe el delta en SEGUNDOS, como el resto del juego.
 * - Si el pool esta lleno, la etiqueta mas vieja se recicla en el acto: por eso
 *   `spawn` nunca falla y `active` nunca pasa de MAX_LABELS.
 *
 * El contenedor tiene que ser una capa posicionada (fixed o absolute) que ya
 * cubra el area de juego: las etiquetas se colocan absolutas contra ella.
 */
export class DamageNumbers {
  private readonly slots: LabelSlot[] = [];
  /** Contador de etiquetas creadas: decide el lado y la fuerza de la deriva. */
  private cursor = 0;

  constructor(container: HTMLElement) {
    for (let index = 0; index < MAX_LABELS; index += 1) {
      const node = el("div", "damage-number");
      styleLabel(node);
      node.hidden = true;
      container.appendChild(node);
      this.slots.push({
        node,
        active: false,
        age: 0,
        life: LIFE_SECONDS,
        x: 0,
        y: 0,
        drift: 0,
        lastX: Number.NaN,
        lastY: Number.NaN,
        lastScale: Number.NaN,
        lastOpacity: Number.NaN,
      });
    }
  }

  /** Etiquetas vivas ahora mismo (0..MAX_LABELS). */
  get active(): number {
    let count = 0;
    for (const slot of this.slots) {
      if (slot.active) count += 1;
    }
    return count;
  }

  /**
   * Lanza un numero en un punto de la pantalla. Con el pool lleno se recicla la
   * etiqueta mas vieja, asi el feedback no se pierde en el disparo sostenido.
   * Coordenadas no finitas se descartan: una proyeccion detras de la camara no
   * tiene que dejar basura en la esquina.
   */
  spawn(screenX: number, screenY: number, text: string): void {
    if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return;

    const slot = this.take();
    const side = this.cursor % 2 === 0 ? 1 : -1;
    const strength = 0.55 + ((this.cursor % 3) / 2) * 0.45;
    this.cursor += 1;

    slot.active = true;
    slot.age = 0;
    slot.life = LIFE_SECONDS;
    slot.x = screenX;
    slot.y = screenY;
    slot.drift = side * DRIFT_SPEED * strength;
    slot.lastX = Number.NaN;
    slot.lastY = Number.NaN;
    slot.lastScale = Number.NaN;
    slot.lastOpacity = Number.NaN;
    slot.node.textContent = text;
    slot.node.hidden = false;
    this.draw(slot);
  }

  /** Avanza el vuelo: sube la etiqueta, la desvanece y recicla la que termino. */
  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const step = Math.min(dt, MAX_STEP);

    for (const slot of this.slots) {
      if (!slot.active) continue;
      slot.age += step;
      if (slot.age >= slot.life) {
        this.recycle(slot);
        continue;
      }
      this.draw(slot);
    }
  }

  /** Suelta todas las etiquetas: Pausa, Game Over, reinicio o cambio de Pantalla. */
  clear(): void {
    for (const slot of this.slots) {
      if (!slot.active) continue;
      this.recycle(slot);
    }
  }

  /** Recicla una etiqueta: queda libre para el proximo spawn. */
  private recycle(slot: LabelSlot): void {
    slot.active = false;
    slot.age = 0;
    slot.lastX = Number.NaN;
    slot.lastY = Number.NaN;
    slot.lastScale = Number.NaN;
    slot.lastOpacity = Number.NaN;
    slot.node.hidden = true;
  }

  /** Primera libre; si no hay, la mas vieja (la de mayor fraccion de vida gastada). */
  private take(): LabelSlot {
    let oldest: LabelSlot | null = null;
    let oldestRatio = -1;

    for (const slot of this.slots) {
      if (!slot.active) return slot;
      const ratio = slot.life > 0 ? slot.age / slot.life : 1;
      if (ratio > oldestRatio) {
        oldestRatio = ratio;
        oldest = slot;
      }
    }

    // El pool esta lleno: se recicla la etiqueta mas vieja. El respaldo solo
    // cubre un pool vacio, que no existe porque el constructor lo llena.
    return oldest ?? this.slots[0];
  }

  /** Escribe posicion, escala y opacidad de un frame, y solo si algo cambio. */
  private draw(slot: LabelSlot): void {
    const progress = slot.life > 0 ? slot.age / slot.life : 1;
    const x = round10(slot.x + slot.drift * slot.age);
    const y = round10(slot.y - RISE_SPEED * slot.age);
    const pop = Math.max(0, 1 - slot.age / POP_SECONDS);
    const scale = Math.round((1 + POP_SCALE * pop) * 100) / 100;
    const fade = progress <= FADE_START ? 1 : 1 - (progress - FADE_START) / (1 - FADE_START);
    const opacity = Math.round(Math.max(0, Math.min(1, fade)) * 100) / 100;

    if (slot.lastX !== x || slot.lastY !== y || slot.lastScale !== scale) {
      slot.lastX = x;
      slot.lastY = y;
      slot.lastScale = scale;
      slot.node.style.transform =
        "translate(-50%, -50%) translate(" + x + "px, " + y + "px) scale(" + scale + ")";
    }
    if (slot.lastOpacity !== opacity) {
      slot.lastOpacity = opacity;
      slot.node.style.opacity = String(opacity);
    }
  }
}
