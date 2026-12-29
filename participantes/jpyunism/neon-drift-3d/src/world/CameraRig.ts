import * as THREE from "three";
import { ARENA, CAMERA } from "../core/Constants";

/**
 * Camara ortografica cenital que sigue al Jugador sin mostrar el filo de la Arena.
 * El encuadre queda fijo en tamano: los objetos no cambian de escala al moverse.
 *
 * La sacudida no mueve el seguimiento: el encuadre base se interpola aparte y la
 * sacudida se suma encima, asi un golpe no deja la camara corrida cuando termina.
 */
export class CameraRig {
  readonly camera: THREE.OrthographicCamera;
  private halfWidth: number = CAMERA.minHalfWidth;
  private halfHeight: number = CAMERA.halfHeight;
  /** Encuadre sin sacudida: es lo que sigue al Jugador. */
  private baseX = 0;
  private baseZ = 0;
  private shakeLeft = 0;
  private shakeDuration = 0;
  private shakeMagnitude = 0;
  private shakeEnabled = true;
  private readonly shakeOffset = new THREE.Vector2();

  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.camera.position.set(0, CAMERA.height, 0);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);
  }

  resize(width: number, height: number): void {
    const aspect = Math.max(width, 1) / Math.max(height, 1);
    // Radio visible constante (ADR 0024): el eje corto muestra siempre lo mismo, asi
    // vertical y horizontal se juegan con la misma dificultad. En horizontal manda el
    // alto y el ancho se estira; en vertical manda el ancho minimo y el alto se estira.
    if (aspect >= 1) {
      this.halfHeight = Math.max(CAMERA.halfHeight, CAMERA.minHalfWidth / aspect);
      this.halfWidth = this.halfHeight * aspect;
    } else {
      this.halfWidth = Math.max(CAMERA.minHalfWidth, CAMERA.halfHeight * aspect);
      this.halfHeight = this.halfWidth / aspect;
    }
    this.camera.left = -this.halfWidth;
    this.camera.right = this.halfWidth;
    this.camera.top = this.halfHeight;
    this.camera.bottom = -this.halfHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Sigue al Jugador manteniendo el encuadre dentro de los bordes de la Arena. */
  follow(target: THREE.Vector3, dt: number): void {
    const limitX = Math.max(0, ARENA.width / 2 - this.halfWidth);
    const limitZ = Math.max(0, ARENA.depth / 2 - this.halfHeight);
    const desiredX = Math.max(-limitX, Math.min(limitX, target.x));
    const desiredZ = Math.max(-limitZ, Math.min(limitZ, target.z));
    const alpha = 1 - Math.exp(-CAMERA.followLerp * dt);
    this.baseX += (desiredX - this.baseX) * alpha;
    this.baseZ += (desiredZ - this.baseZ) * alpha;
    this.applyShake(dt);
  }

  snap(target: THREE.Vector3): void {
    const limitX = Math.max(0, ARENA.width / 2 - this.halfWidth);
    const limitZ = Math.max(0, ARENA.depth / 2 - this.halfHeight);
    this.baseX = Math.max(-limitX, Math.min(limitX, target.x));
    this.baseZ = Math.max(-limitZ, Math.min(limitZ, target.z));
    // Reiniciar el Run no arrastra la sacudida del anterior.
    this.shakeLeft = 0;
    this.shakeDuration = 0;
    this.shakeMagnitude = 0;
    this.shakeOffset.set(0, 0);
    this.camera.position.set(this.baseX, CAMERA.height, this.baseZ);
  }

  /** Apagable desde Ajustes: el original gatea sacudida y hit-stop con el mismo flag. */
  setShakeEnabled(enabled: boolean): void {
    this.shakeEnabled = enabled;
    if (enabled) return;
    this.shakeLeft = 0;
    this.shakeDuration = 0;
    this.shakeMagnitude = 0;
    this.applyShake(0);
  }

  /**
   * Pide una sacudida. Gana la mas fuerte que este corriendo: dos golpes seguidos no
   * se suman, o la camara termina en orbita.
   */
  shake(duration: number, magnitude: number): void {
    if (!this.shakeEnabled || duration <= 0 || magnitude <= 0) return;
    this.shakeDuration = Math.max(duration, this.shakeDuration);
    this.shakeMagnitude = Math.max(magnitude, this.shakeMagnitude);
    this.shakeLeft = Math.max(this.shakeLeft, duration);
  }

  /** Metros que se aparto el encuadre en el ultimo frame: lo lee el gate. */
  get shakeAmount(): number {
    return Math.hypot(this.shakeOffset.x, this.shakeOffset.y);
  }

  private applyShake(dt: number): void {
    if (!this.shakeEnabled || this.shakeLeft <= 0) {
      this.shakeLeft = 0;
      this.shakeDuration = 0;
      this.shakeMagnitude = 0;
      this.shakeOffset.set(0, 0);
    } else {
      this.shakeLeft = Math.max(0, this.shakeLeft - dt);
      const fade = this.shakeDuration > 0 ? this.shakeLeft / this.shakeDuration : 0;
      const amount = this.shakeMagnitude * fade;
      this.shakeOffset.set((Math.random() * 2 - 1) * amount, (Math.random() * 2 - 1) * amount);
    }
    this.camera.position.x = this.baseX + this.shakeOffset.x;
    this.camera.position.z = this.baseZ + this.shakeOffset.y;
    this.camera.position.y = CAMERA.height;
  }

  /** Medio ancho visible, en metros: el aviso de amenazas mide contra esto. */
  get viewHalfWidth(): number {
    return this.halfWidth;
  }

  /** Medio alto visible, en metros. */
  get viewHalfDepth(): number {
    return this.halfHeight;
  }

  /** Radio del circulo visible: sirve para decidir donde aparece la Oleada. */
  viewRadius(): number {
    return Math.hypot(this.halfWidth, this.halfHeight);
  }
}
