import * as THREE from "three";
import { ARENA, CAMERA } from "../core/Constants";

/**
 * Camara ortografica cenital que sigue al Jugador sin mostrar el filo de la Arena.
 * El encuadre queda fijo en tamano: los objetos no cambian de escala al moverse.
 */
export class CameraRig {
  readonly camera: THREE.OrthographicCamera;
  private halfWidth: number = CAMERA.minHalfWidth;
  private halfHeight: number = CAMERA.halfHeight;

  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.camera.position.set(0, CAMERA.height, 0);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);
  }

  resize(width: number, height: number): void {
    const aspect = Math.max(width, 1) / Math.max(height, 1);
    this.halfHeight = Math.max(CAMERA.halfHeight, CAMERA.minHalfWidth / aspect);
    this.halfWidth = this.halfHeight * aspect;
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
    this.camera.position.x += (desiredX - this.camera.position.x) * alpha;
    this.camera.position.z += (desiredZ - this.camera.position.z) * alpha;
    this.camera.position.y = CAMERA.height;
  }

  snap(target: THREE.Vector3): void {
    const limitX = Math.max(0, ARENA.width / 2 - this.halfWidth);
    const limitZ = Math.max(0, ARENA.depth / 2 - this.halfHeight);
    this.camera.position.x = Math.max(-limitX, Math.min(limitX, target.x));
    this.camera.position.z = Math.max(-limitZ, Math.min(limitZ, target.z));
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
