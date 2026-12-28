import { el, mount, withId } from "./dom";
import { viewportSize } from "../core/viewport";

/** Tipos de Enemigo que la capa sabe dibujar. */
export type ThreatKind = "chaser" | "shooter" | "tank";

/**
 * Una Amenaza fuera de cuadro. `x` e `y` son la direccion normalizada desde
 * el centro del area de juego: el valor absoluto llega a 1 en el borde de la
 * pantalla y las dos componentes juntas dan el angulo.
 *
 * Es la direccion de pantalla con Y hacia abajo, que es como se ve el plano XZ
 * con la camara cenital (up = (0, 0, -1)): se le pasa (dx, dz) del Enemigo
 * respecto del Jugador, sin invertir nada. Cualquier magnitud sirve, la flecha
 * se clava igual en el borde.
 */
export interface Threat {
  x: number;
  y: number;
  kind: ThreatKind;
}

/** Tope de flechas simultaneas. El pool se construye una vez y nunca crece. */
const MAX_ARROWS = 8;

/**
 * Margen desde el borde de la pantalla, en pixeles CSS: la flecha mas grande
 * (tank, 27 px) tiene media diagonal de ~19 px y tiene que entrar entera.
 */
const EDGE_PADDING = 22;

/** Debajo de esta longitud la direccion no dice nada y la flecha se descarta. */
const MIN_DIRECTION = 1e-4;

const STYLE_ID = "threat-arrows-style";

/*
 * Estilo propio: la capa vive sobre el lienzo y no depende de ui.css, pero
 * habla su idioma (fondo casi negro, neon, bordes finos) y toma la tipografia
 * y los colores de ahi cuando esa hoja esta cargada.
 */
const STYLE_TEXT = `
#threat-arrows {
  position: fixed;
  inset: 0;
  z-index: 5;
  overflow: hidden;
  pointer-events: none;
  font-family: var(--nd-font, "JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace);
  transition: opacity 220ms ease;
}

/* En las Pantallas sin Run la capa estorba: se apaga, como hace el HUD. */
body[data-screen="menu"] #threat-arrows,
body[data-screen="gameover"] #threat-arrows,
body[data-screen="shop"] #threat-arrows {
  opacity: 0;
}

/* Sin flechas vivas el contenedor queda vacio y sin voz para el lector. */
#threat-arrows[aria-hidden="true"] .threat-arrow { display: none; }

.threat-arrow {
  position: absolute;
  left: 0;
  top: 0;
  width: var(--nd-threat-size, 18px);
  height: var(--nd-threat-size, 18px);
  pointer-events: none;
  transform-origin: 50% 50%;
  will-change: transform;
  /* Chaser como base: un tipo desconocido igual dibuja algo visible. */
  --nd-threat-size: 16px;
  --nd-threat-color: #ff3ea5;
  --nd-threat-glow: rgba(255, 62, 165, 0.72);
  --nd-threat-glow-size: 7px;
}

/*
 * La silueta apunta a +X. La rotacion del contenedor es el angulo de la
 * direccion, asi la punta siempre mira hacia afuera del area de juego.
 */
.threat-arrow-head {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--nd-threat-color);
  clip-path: polygon(0% 0%, 100% 50%, 0% 100%, 26% 50%);
  filter: drop-shadow(0 0 var(--nd-threat-glow-size) var(--nd-threat-glow));
}

/* Chaser: dardo magenta, chico y filoso. */
.threat-arrow--chaser {
  --nd-threat-size: 16px;
  --nd-threat-color: #ff3ea5;
  --nd-threat-glow: rgba(255, 62, 165, 0.72);
  --nd-threat-glow-size: 7px;
}

/* Shooter: chevron ambar con cola, mas grande: se lee como "te apunta". */
.threat-arrow--shooter {
  --nd-threat-size: 21px;
  --nd-threat-color: #ffd23e;
  --nd-threat-glow: rgba(255, 210, 62, 0.68);
  --nd-threat-glow-size: 8px;
}

.threat-arrow--shooter .threat-arrow-head {
  clip-path: polygon(0% 0%, 56% 0%, 100% 50%, 56% 100%, 0% 100%, 30% 50%);
}

/* Tank: bloque violeta, el mas ancho y el que mas brilla. */
.threat-arrow--tank {
  --nd-threat-size: 27px;
  --nd-threat-color: #e2a1ff;
  --nd-threat-glow: rgba(226, 161, 255, 0.78);
  --nd-threat-glow-size: 10px;
}

/* Late despacio: avisa que aguanta y que no conviene cruzarlo de frente. */
.threat-arrow--tank .threat-arrow-head {
  clip-path: polygon(0% 10%, 60% 10%, 100% 50%, 60% 90%, 0% 90%);
  animation: nd-threat-pulse 1500ms ease-in-out infinite;
}

@keyframes nd-threat-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.16); }
}

@media (prefers-reduced-motion: reduce) {
  #threat-arrows { transition: none; }
  .threat-arrow--tank .threat-arrow-head { animation: none; }
}
`;

/** Una flecha del pool con lo ultimo escrito, para no tocar el DOM al pedo. */
interface ArrowSlot {
  node: HTMLElement;
  kind: ThreatKind | null;
  /** NaN fuerza la primera escritura aunque la flecha caiga en 0 grados. */
  left: number;
  top: number;
  rotation: number;
}

/** Inyecta la hoja una sola vez: una regla duplicada por instancia ensucia el head. */
function injectStyle(): void {
  if (document.getElementById(STYLE_ID) !== null) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLE_TEXT;
  document.head.appendChild(style);
}

/**
 * Flechas de Amenaza: avisan por donde viene cada Enemigo que quedo fuera de
 * cuadro. Son DOM como el resto de la interfaz (ADR 0007) y no conocen el
 * juego ni sus sistemas: reciben direcciones normalizadas y nada mas.
 *
 * El pool se construye una vez (MAX_ARROWS nodos con su cabeza) y despues solo
 * se engancha o se suelta del contenedor: durante la Run no se crea ni un nodo.
 * Sin Amenazas el contenedor no tiene hijos y `aria-hidden` lo saca del arbol
 * de accesibilidad; nunca captura eventos porque el juego se juega abajo.
 */
export class ThreatArrows {
  readonly element: HTMLElement;

  private readonly pool: ArrowSlot[] = [];
  private cachedSize: { width: number; height: number } | null = null;
  private enabled = true;
  /** Flechas enganchadas ahora mismo; el DOM se toca solo cuando cambia. */
  private mounted = 0;

  constructor() {
    injectStyle();

    this.element = withId("div", "threat-arrows");
    this.element.setAttribute("aria-hidden", "true");

    for (let index = 0; index < MAX_ARROWS; index += 1) {
      const node = el("div", "threat-arrow");
      node.append(el("span", "threat-arrow-head"));
      this.pool.push({ node, kind: null, left: Number.NaN, top: Number.NaN, rotation: Number.NaN });
    }

    mount(this.element);

    // El viewport se mide una vez y se invalida al redimensionar: nada de leerlo por frame.
    window.addEventListener("resize", () => {
      this.cachedSize = null;
    });
  }

  /**
   * Coloca una flecha por Amenaza, clavada en el borde del area de juego y
   * apuntando hacia afuera. Se dibujan como mucho MAX_ARROWS: el resto se
   * ignora, porque ocho avisos ya son mas de los que un jugador puede leer.
   */
  update(threats: Threat[]): void {
    if (!this.enabled) {
      this.hide();
      return;
    }

    const size = this.measure();
    const centerX = size.width / 2;
    const centerY = size.height / 2;
    const halfWidth = Math.max(centerX - EDGE_PADDING, 1);
    const halfHeight = Math.max(centerY - EDGE_PADDING, 1);

    let used = 0;
    for (const threat of threats) {
      if (used === MAX_ARROWS) break;
      if (!Number.isFinite(threat.x) || !Number.isFinite(threat.y)) continue;

      const length = Math.hypot(threat.x, threat.y);
      if (!(length > MIN_DIRECTION)) continue;

      //
      // Direccion unitaria y despues escala hasta el borde del rectangulo: la
      // flecha se clava en el marco de la pantalla y no en una elipse, asi el
      // borde real es la referencia. El componente que llega antes manda.
      //
      const nx = threat.x / length;
      const ny = threat.y / length;
      const scaleX = Math.abs(nx) < MIN_DIRECTION ? Number.POSITIVE_INFINITY : halfWidth / Math.abs(nx);
      const scaleY = Math.abs(ny) < MIN_DIRECTION ? Number.POSITIVE_INFINITY : halfHeight / Math.abs(ny);
      const scale = Math.min(scaleX, scaleY);

      const rotation = (Math.atan2(ny, nx) * 180) / Math.PI;
      this.place(this.pool[used], threat.kind, centerX + nx * scale, centerY + ny * scale, rotation);
      used += 1;
    }

    this.sync(used);
  }

  /** Ajuste del jugador: apagada, la capa no dibuja nada hasta que la prendan. */
  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.hide();
  }

  /** Suelta todas las flechas: Pausa, Game Over o cualquier Pantalla sin Run. */
  hide(): void {
    this.sync(0);
  }

  /** Viewport cacheado: se mide la primera vez y despues solo al redimensionar. */
  private measure(): { width: number; height: number } {
    const cached = this.cachedSize;
    if (cached !== null) return cached;
    const size = viewportSize();
    this.cachedSize = size;
    return size;
  }

  /** Escribe una flecha del pool, y solo si algo cambio. */
  private place(slot: ArrowSlot, kind: ThreatKind, left: number, top: number, rotation: number): void {
    if (slot.kind !== kind) {
      slot.kind = kind;
      slot.node.className = "threat-arrow threat-arrow--" + kind;
    }

    // Redondeo a una decima de pixel y de grado: un frame quieto no escribe nada.
    const x = Math.round(left * 10) / 10;
    const y = Math.round(top * 10) / 10;
    const angle = Math.round(rotation * 10) / 10;

    if (slot.left !== x) {
      slot.left = x;
      slot.node.style.left = x + "px";
    }
    if (slot.top !== y) {
      slot.top = y;
      slot.node.style.top = y + "px";
    }
    if (slot.rotation !== angle) {
      slot.rotation = angle;
      slot.node.style.transform = "translate(-50%, -50%) rotate(" + angle + "deg)";
    }
  }

  /** Engancha o suelta nodos hasta que el contador coincida: nunca crea ninguno. */
  private sync(count: number): void {
    if (count === this.mounted) return;

    while (this.mounted > count) {
      this.pool[this.mounted - 1].node.remove();
      this.mounted -= 1;
    }
    while (this.mounted < count) {
      this.element.appendChild(this.pool[this.mounted].node);
      this.mounted += 1;
    }

    this.element.setAttribute("aria-hidden", this.mounted === 0 ? "true" : "false");
  }
}
