/**
 * Tarjeta de objetivos de la primera Run.
 *
 * No es una Pantalla: no escribe `dataset.screen`, no congela el bucle y no
 * conoce `game/` ni `systems/`. Es una pieza de DOM tonta que el Juego muestra
 * y actualiza cuando el Run avanza.
 *
 * Vive arriba al centro en escritorio y abajo al centro en tactil, en el hueco que
 * dejan los pulgares. No bloquea el juego: el contenedor no recibe puntero y solo
 * el boton de cerrar lo hace.
 */

import { el, mount, withId } from "./dom";
import { TouchControls } from "./TouchControls";

export interface TutorialGoals {
  move: boolean;
  kills: boolean;
  swap: boolean;
}

/** Una fila de la tarjeta: el nodo y el texto que anuncia su estado. */
interface GoalRow {
  row: HTMLElement;
  state: HTMLElement;
}

const STYLE_ID = "nd-tutorial-style";

/**
 * El estilo viaja con la pieza: no depende del orden en que se cargue ui.css.
 * Usa las variables del juego cuando existen y repite el color por defecto
 * cuando todavia no estan definidas.
 */
const STYLE = `
#tutorial {
  position: fixed;
  top: calc(14px + env(safe-area-inset-top));
  left: 50%;
  z-index: 14;
  display: grid;
  gap: 8px;
  width: min(306px, calc(100% - 24px));
  box-sizing: border-box;
  padding: 10px 32px 11px 12px;
  font-family: var(--nd-font, "JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 1.4;
  letter-spacing: 0.08em;
  color: var(--nd-ink, #e8fbff);
  background: rgba(9, 11, 18, 0.82);
  border: 1px solid var(--nd-line, rgba(57, 230, 255, 0.26));
  border-radius: 6px;
  box-shadow:
    0 0 0 1px rgba(255, 62, 200, 0.06),
    0 18px 48px rgba(0, 0, 0, 0.55),
    inset 0 0 26px rgba(57, 230, 255, 0.05);
  transform: translateX(-50%);
  pointer-events: none;
  -webkit-font-smoothing: antialiased;
  animation: nd-tutorial-in 220ms ease-out;
}

/* El juego esconde capas con hidden, nunca con display. */
#tutorial[hidden] { display: none !important; }


#tutorial .nd-tutorial-kicker {
  margin: 0;
  font-size: 9px;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: var(--nd-magenta, #ff3ec8);
  text-shadow: 0 0 12px rgba(255, 62, 200, 0.35);
}

#tutorial .nd-tutorial-goals {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

#tutorial .nd-tutorial-goal {
  display: grid;
  grid-template-columns: 16px 1fr;
  align-items: baseline;
  gap: 8px;
  color: var(--nd-dim, #7fa8b8);
  transition: color 160ms ease;
}

/* Tilde apagado hasta cumplir: el objetivo se lee igual, pero no grita. */
#tutorial .nd-tutorial-mark {
  font-size: 12px;
  line-height: 1;
  color: var(--nd-accent, #19f0c8);
  opacity: 0.22;
  transition: opacity 160ms ease, text-shadow 160ms ease;
}

#tutorial .nd-tutorial-goal.is-done { color: var(--nd-ink, #e8fbff); }

#tutorial .nd-tutorial-goal.is-done .nd-tutorial-mark {
  opacity: 1;
  text-shadow: 0 0 10px rgba(25, 240, 200, 0.65);
}

/* Estado para lectores de pantalla: el tilde es solo visual. */
#tutorial .nd-tutorial-state {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

#tutorial .nd-tutorial-close {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  font: inherit;
  font-size: 13px;
  line-height: 1;
  color: var(--nd-dim, #7fa8b8);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: pointer;
  pointer-events: auto;
  transition: color 120ms ease, border-color 120ms ease, background 120ms ease;
}

#tutorial .nd-tutorial-close:hover {
  color: var(--nd-ink, #e8fbff);
  border-color: rgba(57, 230, 255, 0.35);
  background: rgba(57, 230, 255, 0.08);
}

#tutorial .nd-tutorial-close:focus-visible {
  outline: 2px solid var(--nd-magenta, #ff3ec8);
  outline-offset: 1px;
}

@keyframes nd-tutorial-in {
  from { opacity: 0; transform: translate(-50%, -6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

@media (max-width: 720px) {
  #tutorial {
    padding: 9px 30px 10px 10px;
    font-size: 10.5px;
  }
}

/*
 * Debajo del ancho de quiebre el HUD se arma compacto y el boton de Pausa se queda
 * con el centro de arriba: ahi la tarjeta ya no entra. Baja al hueco de abajo, que
 * en tactil no toca ningun pulgar y sin dedo queda por encima de los chips de teclas.
 */
@media (max-width: 720px) {
  #tutorial {
    top: auto;
    bottom: calc(10px + env(safe-area-inset-bottom));
    width: min(280px, 52vw);
    font-size: 10px;
  }

  body:not([data-touch="true"]) #tutorial {
    bottom: calc(52px + env(safe-area-inset-bottom));
  }
}

/*
 * En vertical sobra alto: la tarjeta se queda bajo el HUD, fuera del alcance del dedo.
 * La regla repite el selector de "sin dedo" porque, si no, su bottom le gana y la
 * tarjeta queda estirada entre los dos bordes.
 */
@media (orientation: portrait) and (max-width: 720px) {
  #tutorial,
  body:not([data-touch="true"]) #tutorial {
    top: calc(124px + env(safe-area-inset-top));
    bottom: auto;
    width: min(300px, 78vw);
  }
}

@media (prefers-reduced-motion: reduce) {
  #tutorial { animation: none; }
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
 * Objetivos de la primera Run. Nace oculta: el Juego la abre con show(), la
 * actualiza con setGoals() y decide cuando dejar de mostrarla.
 */
export class TutorialOverlay {
  /** El nodo que el Juego puede montar donde quiera; ya viene montado en #ui. */
  readonly element: HTMLElement;
  private readonly goals: Record<keyof TutorialGoals, GoalRow>;

  constructor() {
    ensureStyle();

    const root = withId("div", "tutorial", "nd-tutorial");
    root.hidden = true;
    root.setAttribute("role", "status");
    root.setAttribute("aria-hidden", "true");

    const close = withId("button", "tutorial-close", "nd-tutorial-close");
    close.type = "button";
    close.textContent = "\u00d7";
    close.title = "Cerrar objetivos";
    close.setAttribute("aria-label", "Cerrar objetivos");
    close.addEventListener("click", (event: MouseEvent) => {
      event.stopPropagation();
      this.hide();
    });

    const kicker = el("p", "nd-tutorial-kicker", "Objetivos");
    const list = el("ul", "nd-tutorial-goals");

    const buildRow = (key: keyof TutorialGoals, text: string): GoalRow => {
      const mark = el("span", "nd-tutorial-mark", "\u2713");
      mark.setAttribute("aria-hidden", "true");
      const state = el("span", "nd-tutorial-state", "pendiente");
      const row = el("li", "nd-tutorial-goal");
      row.dataset["goal"] = key;
      row.append(mark, el("span", "nd-tutorial-label", text), state);
      list.append(row);
      return { row, state };
    };

    // En tactil el teclado no existe: los objetivos nombran el control que hay.
    const touch = TouchControls.shouldMount();
    const move = buildRow("move", touch ? "Muevete con el stick izquierdo" : "Muevete con WASD");
    const kills = buildRow("kills", "Mata 3 Enemigos");
    const swap = buildRow(
      "swap",
      touch ? "Cambia de Arma con el boton de al lado de FIRE" : "Cambia de arma con Q",
    );

    root.append(close, kicker, list);
    mount(root);

    this.element = root;
    this.goals = { move, kills, swap };
  }

  show(): void {
    this.element.hidden = false;
    this.element.setAttribute("aria-hidden", "false");
  }

  /**
   * Pinta los tres objetivos. Se puede llamar por frame: si nada cambio, sale
   * sin escribir el DOM.
   */
  setGoals(goals: TutorialGoals): void {
    this.applyGoal(this.goals.move, goals.move);
    this.applyGoal(this.goals.kills, goals.kills);
    this.applyGoal(this.goals.swap, goals.swap);
  }

  hide(): void {
    this.element.hidden = true;
    this.element.setAttribute("aria-hidden", "true");
  }

  isVisible(): boolean {
    return !this.element.hidden;
  }

  /** Marca o desmarca una fila; el tilde y el color salen de la clase is-done. */
  private applyGoal(goal: GoalRow, done: boolean): void {
    if (goal.row.classList.contains("is-done") === done) return;
    goal.row.classList.toggle("is-done", done);
    goal.state.textContent = done ? "completado" : "pendiente";
  }
}
