import * as THREE from "three";
import { COLORS, RETICLE } from "../core/Constants";

/**
 * Reticula del apuntado: un anillo dibujado sobre el piso que se cierra cuando el iman
 * engancha un objetivo.
 *
 * Es la parte visible de la asistencia. Sin ella el tiro se desviaria solo y pareceria un
 * bug; con ella se lee como punteria. No conoce el juego: Game le pasa el punto de apuntado
 * y si hay objetivo enganchado, nada mas.
 */
export class Reticle {
  private readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly pupil: THREE.Mesh;
  private readonly ringMaterial: THREE.MeshBasicMaterial;
  private readonly pupilMaterial: THREE.MeshBasicMaterial;
  private locked = false;

  constructor(scene: THREE.Scene) {
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.reticle,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(RETICLE.radius - RETICLE.thickness, RETICLE.radius, 40),
      this.ringMaterial,
    );
    this.ring.rotation.x = -Math.PI / 2;

    this.pupilMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.reticleLock,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.pupil = new THREE.Mesh(new THREE.CircleGeometry(RETICLE.radius * 0.13, 16), this.pupilMaterial);
    this.pupil.rotation.x = -Math.PI / 2;
    this.pupil.visible = false;

    this.group.add(this.ring, this.pupil);
    this.group.position.y = RETICLE.height;
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Punto de apuntado del frame y si el iman engancho algo. */
  setAim(point: THREE.Vector3, locked: boolean): void {
    this.group.position.x = point.x;
    this.group.position.z = point.z;
    this.group.visible = true;
    this.locked = locked;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /** Cierra o abre el anillo con suavizado: el cambio no puede ser un salto. */
  update(dt: number): void {
    const target = this.locked ? RETICLE.lockedScale : 1;
    const alpha = Math.min(1, RETICLE.lerp * dt);
    const scale = this.ring.scale.x + (target - this.ring.scale.x) * alpha;
    this.ring.scale.set(scale, 1, scale);
    this.ringMaterial.color.setHex(this.locked ? COLORS.reticleLock : COLORS.reticle);
    this.ringMaterial.opacity = this.locked ? 0.95 : 0.55;
    this.pupil.visible = this.locked;
  }
}
