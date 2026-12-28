/**
 * Chips de teclas del HUD: la fila que recuerda con que se juega mientras el
 * jugador mira el centro de la Arena.
 *
 * No es una Pantalla ni bloquea el juego: el contenedor no recibe puntero y
 * solo los chips lo hacen. Cerrar la fila es una decision de quien juega, asi
 * que la pieza solo avisa con `onDismiss`; persistirla es del Juego.
 */

import { el, mount, withId } from "./dom";

/** Un chip: la tecla que se aprieta y lo que hace. */
interface HintChip {
  key: string;
  label: string;
}

const HINTS: readonly HintChip[] = [
  { key: "WASD", label: "mover" },
  { key: "mouse", label: "apuntar" },
  { key: "click", label: "disparar" },
  { key: "Q", label: "arma" },
  { key: "Espacio", label: "esquiva" },
  { key: "ESC", label: "pausa" },
];

const STYLE_ID = "nd-hints-style";

/**
 * El estilo viaja con la pieza: no depende del orden en que se cargue ui.css.
 * Toma las variables del juego y cae en los mismos colores si no existen.
 */
const STYLE = `
#key-hints {
  position: fixed;
  bottom: calc(14px + env(safe-area-inset-bottom));
  left: 50%;
  z-index: 12;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  max-width: calc(100% - 24px);
  box-sizing: border-box;
  padding: 5px 7px;
  font-family: var(--nd-font, "JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace);
  font-size: 10px;
  line-height: 1.2;
  color: var(--nd-ink, #e8fbff);
  background: rgba(9, 11, 18, 0.62);
  border: 1px solid var(--nd-line, rgba(57, 230, 255, 0.26));
  border-radius: 4px;
  box-shadow: inset 0 0 18px rgba(57, 230, 255, 0.06);
  transform: translateX(-50%);
  pointer-events: none;
  -webkit-font-smoothing: antialiased;
  animation: nd-hints-in 200ms ease-out;
}

#key-hints[hidden] { display: none !important; }

/* Los chips son lo unico que recibe puntero, como pide el HUD. */
#key-hints .nd-hint {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 2px 6px;
  white-space: nowrap;
  background: rgba(57, 230, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  pointer-events: auto;
}

#key-hints .nd-hint-key {
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--nd-cyan, #39e6ff);
}

#key-hints .nd-hint-label {
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--nd-dim, #7fa8b8);
}

#key-hints .nd-hints-sep {
  color: var(--nd-dim, #7fa8b8);
  opacity: 0.6;
  pointer-events: none;
}

#key-hints .nd-hints-close {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin-left: 1px;
  padding: 0;
  font: inherit;
  font-size: 11px;
  line-height: 1;
  color: var(--nd-dim, #7fa8b8);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: pointer;
  pointer-events: auto;
  transition: color 120ms ease, border-color 120ms ease, background 120ms ease;
}

#key-hints .nd-hints-close:hover {
  color: var(--nd-ink, #e8fbff);
  border-color: rgba(57, 230, 255, 0.35);
  background: rgba(57, 230, 255, 0.08);
}

#key-hints .nd-hints-close:focus-visible {
  outline: 2px solid var(--nd-magenta, #ff3ec8);
  outline-offset: 1px;
}

@keyframes nd-hints-in {
  from { opacity: 0; transform: translate(-50%, 6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

@media (max-width: 720px) {
  #key-hints { gap: 4px; padding: 4px 6px; }
  #key-hints .nd-hint { padding: 2px 5px; }
}

@media (prefers-reduced-motion: reduce) {
  #key-hints { animation: none; }
}
`;

/** Inyecta la hoja una sola vez: dos instancias no duplican el estilo. */
function ensureStyle(): void {
  if (document.getElementById(STYLE_ID) !== null) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.appendChild(style);
}

/**
 * Fila de ayudas de control, abajo al centro. El Juego la muestra al empezar,
 * la esconde cuando quiere y persiste el cierre que llega por `onDismiss`.
 */
export class KeyHints {
  /** El nodo que el Juego puede montar donde quiera; ya viene montado en #ui. */
  readonly element: HTMLElement;
  /** Se dispara solo cuando la persona cierra los chips, no en un hide() del Juego. */
  onDismiss: (() => void) | null = null;

  constructor() {
    ensureStyle();

    const root = withId("div", "key-hints", "nd-hints");
    root.hidden = true;
    // Ayuda estatica: el rol la expone, aria-live off evita que se anuncie sola.
    root.setAttribute("role", "status");
    root.setAttribute("aria-live", "off");
    root.setAttribute("aria-hidden", "true");

    HINTS.forEach((hint, index) => {
      if (index > 0) {
        const sep = el("span", "nd-hints-sep", "\u00b7");
        sep.setAttribute("aria-hidden", "true");
        root.append(sep);
      }
      const chip = el("span", "nd-hint");
      chip.append(el("kbd", "nd-hint-key", hint.key), el("span", "nd-hint-label", hint.label));
      root.append(chip);
    });

    const close = withId("button", "hints-close", "nd-hints-close");
    close.type = "button";
    close.textContent = "\u00d7";
    close.title = "Ocultar ayudas de control";
    close.setAttribute("aria-label", "Ocultar ayudas de control");
    close.addEventListener("click", (event: MouseEvent) => {
      event.stopPropagation();
      const dismissed = this.onDismiss;
      this.hide();
      if (dismissed !== null) dismissed();
    });
    root.append(close);

    mount(root);
    this.element = root;
  }

  show(): void {
    this.element.hidden = false;
    this.element.setAttribute("aria-hidden", "false");
  }

  hide(): void {
    this.element.hidden = true;
    this.element.setAttribute("aria-hidden", "true");
  }

  isVisible(): boolean {
    return !this.element.hidden;
  }
}
