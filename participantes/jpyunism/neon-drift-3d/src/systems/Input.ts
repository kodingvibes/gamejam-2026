import * as THREE from "three";

/** Teclado, mouse y tactil. No conoce el juego: solo reporta intencion. */
export class Input {
  readonly pointer = new THREE.Vector2(0, -0.6);
  firing = false;
  onDash: (() => void) | null = null;
  onRestart: (() => void) | null = null;
  onMute: (() => void) | null = null;
  onSwap: (() => void) | null = null;
  onPause: (() => void) | null = null;
  onGesture: (() => void) | null = null;

  private readonly keys = new Set<string>();
  /** Stick de marcha en [-1, 1] sobre (x, z). */
  private readonly touchMove = new THREE.Vector2();
  /** Stick de apuntado en [-1, 1] sobre (x, z). */
  private readonly touchAim = new THREE.Vector2();
  private touchAimActive = false;
  private touchFiring = false;
  /** true desde que el puntero se movio, hasta que Game lo consume: el mouse manda. */
  private mouseMoved = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    // En window, no en el canvas: la capa tactil tapa el canvas y se comeria el puntero, que es
    // justo el movimiento con el que el mouse recupera el apuntado en un equipo hibrido.
    window.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointerup", this.handlePointerUp);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      this.keys.add(event.code);
      return;
    }
    this.keys.add(event.code);
    this.onGesture?.();
    if (event.code === "KeyR" && this.onRestart) this.onRestart();
    if (event.code === "Space" && this.onDash) this.onDash();
    if (event.code === "KeyM" && this.onMute) this.onMute();
    if (event.code === "KeyQ" && this.onSwap) this.onSwap();
    if (event.code === "Escape" && this.onPause) this.onPause();
    if (event.code === "Space") event.preventDefault();
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.firing = false;
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") this.mouseMoved = true;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  };

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.onGesture?.();
    this.handlePointerMove(event);
    this.firing = true;
  };

  private handlePointerUp = (): void => {
    this.firing = false;
  };

  /** Direccion de movimiento en el plano (x, z), normalizada. */
  moveVector(target: THREE.Vector2): THREE.Vector2 {
    let x = this.touchMove.x;
    let z = this.touchMove.y;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) z -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) z += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    target.set(x, z);
    if (target.lengthSq() > 1) target.normalize();
    return target;
  }

  isFiring(): boolean {
    return this.firing || this.touchFiring;
  }

  /**
   * true si el mouse se movio desde la ultima consulta. Game lo usa para devolverle el
   * apuntado al puntero: en un portatil con pantalla tactil, tocar el stick lo dejaba
   * apuntando por stick hasta el proximo Run.
   */
  consumeMouseMoved(): boolean {
    const moved = this.mouseMoved;
    this.mouseMoved = false;
    return moved;
  }

  /** Stick de marcha: la capa tactil escribe el vector ya normalizado. */
  setTouchMove(x: number, z: number): void {
    this.touchMove.set(x, z);
    if (this.touchMove.lengthSq() > 1) this.touchMove.normalize();
  }

  /** Stick de apuntado: sin magnitud se suelta y el apuntado cae al de marcha. */
  setTouchAim(x: number, z: number): void {
    this.touchAim.set(x, z);
    this.touchAimActive = this.touchAim.lengthSq() > 0;
  }

  releaseTouchAim(): void {
    this.touchAim.set(0, 0);
    this.touchAimActive = false;
  }

  setTouchFiring(firing: boolean): void {
    this.touchFiring = firing;
    if (firing) this.firing = false;
  }

  /** Direccion a la que apunta el stick, o null si el dedo no esta en el. */
  touchAimDirection(): THREE.Vector2 | null {
    return this.touchAimActive ? this.touchAim : null;
  }

  /** Direccion de marcha del stick, o null si esta quieto. */
  touchMoveDirection(): THREE.Vector2 | null {
    return this.touchMove.lengthSq() > 0 ? this.touchMove : null;
  }

  clear(): void {
    this.keys.clear();
    this.firing = false;
    this.touchFiring = false;
    this.touchMove.set(0, 0);
    this.releaseTouchAim();
  }
}
