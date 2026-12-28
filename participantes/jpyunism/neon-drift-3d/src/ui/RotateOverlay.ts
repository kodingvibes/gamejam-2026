import "./ui.css";
import { el, mount, stack, withId } from "./dom";
import { isTouchDevice } from "../systems/MobileBootstrap";

/**
 * Aviso de rotacion: en portrait y con dedo no hay forma de jugar —el encuadre
 * cenital y los dos sticks piden horizontal— asi que una capa tapa todo en vez
 * de dejar al jugador adivinando por que el apuntado no llega.
 *
 * No es una Pantalla: no escribe dataset.screen ni congela nada del juego, solo
 * se dibuja encima mientras la orientacion sea la equivocada. En escritorio no
 * aparece nunca, aunque la ventana sea alta: sin dedo, una ventana vertical es
 * una ventana rara, no un telefono.
 */
export class RotateOverlay {
  private readonly root: HTMLElement;
  private readonly portrait = window.matchMedia("(orientation: portrait)");
  private mounted = false;

  constructor() {
    const root = withId("div", "rotate");
    root.hidden = true;
    root.append(
      stack(
        "rotate-panel",
        el("div", "rotate-icon", "⟳"),
        el("p", "rotate-title", "Gira el dispositivo"),
        el("p", "rotate-hint", "Se juega en horizontal"),
      ),
    );
    this.root = root;
  }

  /** Monta la capa y la deja escuchando la orientacion. Sin argumentos. */
  mount(): void {
    if (this.mounted) return;
    this.mounted = true;
    mount(this.root);
    // matchMedia alcanza en los navegadores modernos; orientationchange y resize
    // cubren a los que no disparan el change del media query al rotar.
    this.portrait.addEventListener("change", this.sync);
    window.addEventListener("orientationchange", this.sync);
    window.addEventListener("resize", this.sync);
    this.sync();
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  private readonly sync = (): void => {
    this.root.hidden = !(this.mounted && isTouchDevice() && this.portrait.matches);
  };
}
