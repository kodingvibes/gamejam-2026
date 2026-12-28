import "./ui.css";
import { TOUCH } from "../core/Constants";
import { viewportSize } from "../core/viewport";
import type { Input } from "../systems/Input";
import { mount, withId } from "./dom";

/** Lo que la capa tactil le pide al juego. No conoce Game ni los sistemas. */
export interface TouchActions {
  onSwapWeapon(): void;
  onPause(): void;
  onDash(): void;
  onGesture(): void;
}

type Side = "move" | "aim";

interface StickState {
  base: HTMLElement;
  knob: HTMLElement;
  /** Puntero que tiene tomado el stick; -1 si esta libre. */
  pointerId: number;
  anchorX: number;
  anchorY: number;
}

/** Punto del recorrido limitado al radio del stick, en pixeles. */
function clampToRadius(dx: number, dy: number, radius: number): { x: number; y: number } {
  const length = Math.hypot(dx, dy);
  if (length <= radius) return { x: dx, y: dy };
  return { x: (dx / length) * radius, y: (dy / length) * radius };
}

/**
 * Controles tactiles del Port: un stick flotante por mitad de pantalla —la
 * izquierda mueve, la derecha apunta— y botones de disparo, cambio de Arma y
 * Pausa. El stick no tiene base fija: el dedo apoya donde quiere y desde ahi
 * cuenta el recorrido, asi que se juega sin mirar el borde de la pantalla.
 *
 * Son DOM como el resto de la interfaz (ADR 0007) y escuchan en la ventana en
 * fase de captura filtrando `pointerType === "touch"`: un portatil con pantalla
 * tactil conserva el mouse, y el gate puede mandar toques sinteticos.
 */
export class TouchControls {
  /** Solo se monta si hay dedo o si la URL lo pide (`?touch=1`). */
  static shouldMount(): boolean {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    return coarse || navigator.maxTouchPoints > 0 || window.location.search.includes("touch=1");
  }

  private readonly sticks: Record<Side, StickState>;
  private readonly buttons: HTMLElement[] = [];
  private readonly fire: HTMLButtonElement;
  private readonly dash: HTMLButtonElement;
  private dashCooling = false;

  constructor(private readonly input: Input, private readonly actions: TouchActions) {
    const root = withId("div", "touch");
    root.style.setProperty("--nd-stick", TOUCH.stickRadius + "px");
    root.style.setProperty("--nd-fire", TOUCH.fireRadius + "px");

    const build = (side: Side): StickState => {
      const base = withId("div", "touch-stick-" + side, "touch-stick");
      const knob = withId("div", "touch-knob-" + side, "touch-knob");
      base.append(knob);
      root.append(base);
      return { base, knob, pointerId: -1, anchorX: 0, anchorY: 0 };
    };
    this.sticks = { move: build("move"), aim: build("aim") };

    this.fire = withId("button", "touch-fire", "touch-button touch-button--fire");
    this.fire.type = "button";
    this.fire.textContent = "FIRE";
    this.fire.title = "Manten apretado para disparar";
    const stopFire = (): void => {
      this.fire.classList.remove("is-pressed");
      this.input.setTouchFiring(false);
    };
    this.fire.addEventListener("pointerdown", (event: PointerEvent) => {
      event.preventDefault();
      this.fire.classList.add("is-pressed");
      this.input.setTouchFiring(true);
      this.actions.onGesture();
    });
    this.fire.addEventListener("pointerup", stopFire);
    this.fire.addEventListener("pointercancel", stopFire);
    this.fire.addEventListener("pointerleave", stopFire);
    this.fire.addEventListener("contextmenu", (event: Event) => event.preventDefault());

    // Esquivar: mismo rol que Espacio en escritorio, con el pulgar derecho.
    const dash = withId("button", "touch-dash", "touch-button");
    dash.type = "button";
    dash.textContent = "DASH";
    dash.title = "Esquivar";
    dash.addEventListener("pointerdown", (event: PointerEvent) => {
      event.preventDefault();
      this.actions.onDash();
      this.actions.onGesture();
    });
    this.dash = dash;

    const swap = withId("button", "touch-swap", "touch-button touch-button--small");
    swap.type = "button";
    swap.textContent = "⇄";
    swap.title = "Cambia de Arma";
    swap.addEventListener("click", () => this.actions.onSwapWeapon());

    const pause = withId("button", "touch-pause", "touch-button touch-button--small");
    pause.type = "button";
    pause.textContent = "II";
    pause.title = "Pausa";
    pause.addEventListener("click", () => this.actions.onPause());

    root.append(swap, pause, this.dash, this.fire);
    this.buttons.push(this.fire, swap, pause, this.dash);
    mount(root);

    document.body.dataset["touch"] = "true";
    window.addEventListener("pointerdown", this.handleDown, true);
    window.addEventListener("pointermove", this.handleMove, true);
    window.addEventListener("pointerup", this.handleUp, true);
    window.addEventListener("pointercancel", this.handleUp, true);
  }

  /** El dash enfria: se atenua el boton mientras no esta disponible. */
  setDashCooling(cooling: boolean): void {
    if (cooling === this.dashCooling) return;
    this.dashCooling = cooling;
    this.dash.classList.toggle("is-cooling", cooling);
    this.dash.setAttribute("aria-disabled", cooling ? "true" : "false");
  }

  /** Suelta todo: el juego lo pide al pausar, morir o cambiar de pantalla. */
  release(): void {
    for (const side of ["move", "aim"] as const) this.resetStick(side);
    this.input.setTouchFiring(false);
    this.fire.classList.remove("is-pressed");
  }

  private resetStick(side: Side): void {
    const state = this.sticks[side];
    state.pointerId = -1;
    state.base.classList.remove("is-active");
    state.base.style.left = "";
    state.base.style.top = "";
    state.knob.style.transform = "";
    this.emit(side, 0, 0);
  }

  /** Un toque sobre los botones es del boton, no del stick. */
  private isButton(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    return this.buttons.some((button) => button.contains(target));
  }

  private handleDown = (event: PointerEvent): void => {
    if (event.pointerType !== "touch") return;
    if (document.body.dataset["screen"] !== "run") return;
    if (this.isButton(event.target)) return;
    const side: Side = event.clientX < viewportSize().width / 2 ? "move" : "aim";
    const state = this.sticks[side];
    if (state.pointerId !== -1) return;
    event.preventDefault();
    this.actions.onGesture();
    state.pointerId = event.pointerId;
    state.anchorX = event.clientX;
    state.anchorY = event.clientY;
    state.base.style.left = event.clientX - TOUCH.stickRadius + "px";
    state.base.style.top = event.clientY - TOUCH.stickRadius + "px";
    state.base.classList.add("is-active");
    state.knob.style.transform = "translate(0px, 0px)";
    this.emit(side, 0, 0);
  };

  private handleMove = (event: PointerEvent): void => {
    const side = this.owner(event.pointerId);
    if (side === null) return;
    event.preventDefault();
    const state = this.sticks[side];
    const point = clampToRadius(
      event.clientX - state.anchorX,
      event.clientY - state.anchorY,
      TOUCH.stickRadius,
    );
    state.knob.style.transform = "translate(" + point.x + "px, " + point.y + "px)";
    const magnitude = Math.hypot(point.x, point.y) / TOUCH.stickRadius;
    if (magnitude < TOUCH.deadZone) {
      this.emit(side, 0, 0);
      return;
    }
    this.emit(side, point.x / TOUCH.stickRadius, point.y / TOUCH.stickRadius);
  };

  private handleUp = (event: PointerEvent): void => {
    const side = this.owner(event.pointerId);
    if (side === null) return;
    this.resetStick(side);
  };

  /** Lado que esta siguiendo ese puntero. */
  private owner(pointerId: number): Side | null {
    if (this.sticks.move.pointerId === pointerId) return "move";
    if (this.sticks.aim.pointerId === pointerId) return "aim";
    return null;
  }

  private emit(side: Side, x: number, y: number): void {
    if (side === "move") this.input.setTouchMove(x, y);
    else this.input.setTouchAim(x, y);
  }
}
