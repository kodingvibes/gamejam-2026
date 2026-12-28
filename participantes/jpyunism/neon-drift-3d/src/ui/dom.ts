/**
 * Utilidades de DOM compartidas por el HUD y los overlays.
 * La interfaz vive fuera del canvas: cada modulo crea su propio DOM y lo monta
 * en #ui, el unico contenedor que provee el HTML.
 */

/** Pantallas que el gate lee en document.body.dataset.screen. */
export type Screen = "menu" | "run" | "levelup" | "pause" | "gameover" | "shop";

/** Aviso de que las monedas persistidas cambiaron (compra en la tienda). */
export const META_CHANGED_EVENT = "neon-drift:meta-changed";

/** Crea un elemento con clase y texto opcionales. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined && className !== "") node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Elemento con id: los nodos que consulta el gate se crean siempre asi. */
export function withId<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  id: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = el(tag, className);
  node.id = id;
  return node;
}

/** Div con hijos, para componer DOM sin encadenar append suelto. */
export function stack(className: string, ...children: (HTMLElement | string)[]): HTMLElement {
  const node = el("div", className);
  node.append(...children);
  return node;
}

/** Contenedor de interfaz: #ui si el HTML lo provee, si no el body. */
export function uiRoot(): HTMLElement {
  return document.getElementById("ui") ?? document.body;
}

/**
 * Monta una capa en la interfaz. Si el HTML trae un nodo con el mismo id
 * (markup viejo), lo saca: el DOM de la interfaz es de estos modulos.
 */
export function mount(node: HTMLElement): void {
  if (node.id !== "") {
    const previous = document.getElementById(node.id);
    if (previous !== null && previous !== node) previous.remove();
  }
  uiRoot().appendChild(node);
}

/**
 * Capas modales que pueden reclamar la pantalla. La visible con mas prioridad
 * gana, asi el dataset nunca queda mintiendo cuando una capa tapa a otra.
 */
const SCREEN_LAYERS: { id: string; screen: Screen; priority: number }[] = [];

/** Anota una capa modal para que refreshScreen la tenga en cuenta. */
export function registerScreenLayer(id: string, screen: Screen, priority: number): void {
  if (SCREEN_LAYERS.some((layer) => layer.id === id)) return;
  SCREEN_LAYERS.push({ id, screen, priority });
}

/** Publica la pantalla que corresponde al DOM visible; sin capas visibles es el Run. */
export function refreshScreen(): void {
  let screen: Screen = "run";
  let best = Number.NEGATIVE_INFINITY;
  for (const layer of SCREEN_LAYERS) {
    if (layer.priority <= best) continue;
    const node = document.getElementById(layer.id);
    if (node === null || node.hidden) continue;
    screen = layer.screen;
    best = layer.priority;
  }
  if (document.body.dataset["screen"] !== screen) document.body.dataset["screen"] = screen;
}

/** Avisa a las demas capas que MetaProgress cambio. */
export function announceMetaChange(): void {
  document.dispatchEvent(new Event(META_CHANGED_EVENT));
}

/**
 * Se queda con el teclado mientras el overlay esta visible.
 * Escucha en captura: un overlay modal tiene que ganarle al Input del juego,
 * que escucha en burbuja sobre window y por eso no llega a ver la tecla.
 * Devuelve la funcion que suelta el listener.
 */
export function ownKeys(handler: (event: KeyboardEvent) => boolean): () => void {
  const listener = (event: KeyboardEvent): void => {
    if (!handler(event)) return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("keydown", listener, true);
  return () => window.removeEventListener("keydown", listener, true);
}

/** Escribe texto solo si cambio: el HUD se actualiza a 60 fps. */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent === text) return;
  node.textContent = text;
}

/** Ancho en porcentaje, sin tocar el DOM si no cambio. */
export function setWidthPercent(node: HTMLElement, percent: number): void {
  const value = percent.toFixed(1) + "%";
  if (node.style.width === value) return;
  node.style.width = value;
}
