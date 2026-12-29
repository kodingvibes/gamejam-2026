import * as THREE from "three";
import { COLORS, RETICLE } from "../core/Constants";

/**
 * Reticula del apuntado: un anillo sobre el piso con marcas de eje, halo y punto central.
 *
 * Es el punto del puntero del Jugador y no se mueve de ahi: el Iman no la pega al Hostil mas
 * cercano. Lo unico que cambia cuando hay algo a tiro es el color, que pasa a ambar. La
 * geometria no se toca, asi que la mira no se encoge ni se corre bajo el dedo del Jugador.
 *
 * Dos cosas la hacian dificil de ver. Una, el anillo vive a ras del piso y con prueba de
 * profundidad lo tapaba el propio Hostil enganchado, justo cuando el Auto-fire lo usa: por
 * eso se dibuja por encima de todo (`depthTest: false` + `renderOrder`). La otra, el brillo
 * aditivo solo no contrasta sobre un casco claro: por eso lleva un respaldo oscuro debajo,
 * que le da el borde que el brillo no puede dar.
 */
export class Reticle {
  private readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly backing: THREE.Mesh;
  private readonly halo: THREE.Mesh;
  private readonly pupil: THREE.Mesh;
  private readonly ticks: THREE.Mesh[] = [];
  private readonly ringMaterial: THREE.MeshBasicMaterial;
  private readonly backingMaterial: THREE.MeshBasicMaterial;
  private readonly haloMaterial: THREE.MeshBasicMaterial;
  private readonly pupilMaterial: THREE.MeshBasicMaterial;
  private readonly tickMaterial: THREE.MeshBasicMaterial;
  private locked = false;

  constructor(scene: THREE.Scene) {
    this.backingMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.background,
      transparent: true,
      opacity: RETICLE.backingOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    });
    this.backing = new THREE.Mesh(
      new THREE.RingGeometry(
        RETICLE.radius - RETICLE.thickness * 1.6,
        RETICLE.radius + RETICLE.thickness * 1.6,
        48,
      ),
      this.backingMaterial,
    );
    this.backing.rotation.x = -Math.PI / 2;

    this.ringMaterial = this.glowMaterial(COLORS.reticle, RETICLE.idleOpacity);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(RETICLE.radius - RETICLE.thickness, RETICLE.radius, 48),
      this.ringMaterial,
    );
    this.ring.rotation.x = -Math.PI / 2;

    this.haloMaterial = this.glowMaterial(COLORS.reticle, RETICLE.haloOpacity);
    const haloOuter = RETICLE.radius + RETICLE.haloGap;
    this.halo = new THREE.Mesh(
      new THREE.RingGeometry(haloOuter - RETICLE.thickness * 0.5, haloOuter, 48),
      this.haloMaterial,
    );
    this.halo.rotation.x = -Math.PI / 2;

    this.pupilMaterial = this.glowMaterial(COLORS.reticle, 0.95);
    this.pupil = new THREE.Mesh(new THREE.CircleGeometry(RETICLE.radius * 0.14, 20), this.pupilMaterial);
    this.pupil.rotation.x = -Math.PI / 2;

    // Cuatro marcas fuera del anillo: es lo que hace que se lea como mira y no como un
    // circulo suelto en el piso.
    this.tickMaterial = this.glowMaterial(COLORS.reticle, RETICLE.idleOpacity);
    const offset = RETICLE.radius + RETICLE.haloGap + RETICLE.tickLength * 0.5;
    for (const [x, z, rotation] of [
      [offset, 0, 0],
      [-offset, 0, 0],
      [0, offset, Math.PI / 2],
      [0, -offset, Math.PI / 2],
    ] as const) {
      const tick = new THREE.Mesh(
        new THREE.PlaneGeometry(RETICLE.tickWidth, RETICLE.tickLength),
        this.tickMaterial,
      );
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = rotation;
      tick.position.set(x, 0, z);
      this.ticks.push(tick);
    }

    this.group.add(this.backing, this.halo, this.ring, this.pupil, ...this.ticks);
    this.group.position.y = RETICLE.height;
    this.group.visible = false;
    for (const mesh of this.group.children) mesh.renderOrder = RETICLE.renderOrder;
    scene.add(this.group);
  }

  /** Material plano aditivo que se dibuja siempre encima del mundo. */
  private glowMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      // Sin prueba de profundidad: el anillo esta en el piso y el Hostil enganchado lo tapa.
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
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

  /** Estado para el Gate: si se ve, si esta enganchada y si se dibuja por encima. */
  debug(): { visible: boolean; locked: boolean; onTop: boolean; x: number; z: number } {
    return {
      visible: this.group.visible,
      locked: this.locked,
      onTop: !this.ringMaterial.depthTest && this.ring.renderOrder > 0,
      x: this.group.position.x,
      z: this.group.position.z,
    };
  }

  /** Aplica el acento de enganche. La geometria no cambia: el anillo no se mueve ni se cierra. */
  update(): void {
    // Con algo a tiro pasa a ambar y suma cuerpo.
    const color = this.locked ? COLORS.reticleLock : COLORS.reticle;
    for (const material of [this.ringMaterial, this.haloMaterial, this.pupilMaterial, this.tickMaterial]) {
      material.color.setHex(color);
    }
    this.ringMaterial.opacity = this.locked ? RETICLE.lockedOpacity : RETICLE.idleOpacity;
    this.tickMaterial.opacity = this.locked ? RETICLE.lockedOpacity : RETICLE.idleOpacity;
    this.haloMaterial.opacity = this.locked ? RETICLE.haloOpacity * 1.6 : RETICLE.haloOpacity;
    this.pupilMaterial.opacity = this.locked ? 1 : 0.95;
  }
}
