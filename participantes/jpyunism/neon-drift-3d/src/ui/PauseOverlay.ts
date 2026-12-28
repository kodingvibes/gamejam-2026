import "./ui.css";
import { el, mount, refreshScreen, registerScreenLayer, stack, withId } from "./dom";

/** Prioridad de la capa: debajo del level-up, arriba del menu. */
const LAYER_PRIORITY = 20;

/** Acciones que el Run expone mientras esta en pausa. */
export interface PauseActions {
  resume(): void;
  menu(): void;
  settings(): void;
}

/**
 * Panel de pausa: reanudar, volver al menu o abrir ajustes. No escucha teclas
 * propias porque ESC lo maneja Game (es el mismo atajo que pausa el Run);
 * duplicarlo aca reanudaria dos veces.
 */
export class PauseOverlay {
  private readonly root: HTMLElement;
  private actions: PauseActions | null = null;

  constructor() {
    const root = withId("div", "pause", "overlay overlay--pause");
    root.hidden = true;

    const resume = withId("button", "pause-resume", "nd-button nd-button--primary");
    resume.type = "button";
    resume.textContent = "Reanudar";
    resume.addEventListener("click", () => this.actions?.resume());

    const settings = withId("button", "pause-settings", "nd-button");
    settings.type = "button";
    settings.textContent = "Ajustes";
    settings.addEventListener("click", () => this.actions?.settings());

    const menu = withId("button", "pause-menu", "nd-button nd-button--ghost");
    menu.type = "button";
    menu.textContent = "Volver al menu";
    menu.addEventListener("click", () => this.actions?.menu());

    const panel = stack(
      "overlay-panel pause-panel",
      el("h2", "overlay-title", "Pausa"),
      el("p", "overlay-hint", "ESC reanuda el Run"),
      stack("pause-actions", resume, settings, menu),
    );
    root.append(panel);
    mount(root);
    registerScreenLayer("pause", "pause", LAYER_PRIORITY);
    this.root = root;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(actions: PauseActions): void {
    this.actions = actions;
    this.root.hidden = false;
    refreshScreen();
  }

  hide(): void {
    this.root.hidden = true;
    this.actions = null;
    refreshScreen();
  }
}
