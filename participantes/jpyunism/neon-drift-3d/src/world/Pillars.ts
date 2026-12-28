import * as THREE from "three";
import { ARENA, COLORS, MAP } from "../core/Constants";

export interface Pillar {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

/**
 * Pilares de la Arena. Bloquean el movimiento del Jugador y de los enemigos, pero
 * no los proyectiles: en el original las balas tampoco chocan con los pilares.
 * Los cuerpos son sensores, asi que el bloqueo se resuelve empujando la posicion
 * fuera del rectangulo, no con colisiones de Rapier.
 */
export class PillarField {
  readonly pillars: Pillar[] = [];
  readonly group = new THREE.Group();

  constructor(private readonly rng: () => number = Math.random) {}

  generate(): void {
    this.clear();
    const halfSafe = MAP.safeSize / 2;
    const limitX = ARENA.width / 2 - ARENA.wallThickness - MAP.pillarSizeMax;
    const limitZ = ARENA.depth / 2 - ARENA.wallThickness - MAP.pillarSizeMax;
    const target = Math.round(MAP.pillarsMin + this.rng() * (MAP.pillarsMax - MAP.pillarsMin));

    for (let index = 0; index < target; index += 1) {
      for (let attempt = 0; attempt < MAP.attempts; attempt += 1) {
        const sizeX = MAP.pillarSizeMin + this.rng() * (MAP.pillarSizeMax - MAP.pillarSizeMin);
        const sizeZ = MAP.pillarSizeMin + this.rng() * (MAP.pillarSizeMax - MAP.pillarSizeMin);
        const x = (this.rng() * 2 - 1) * (limitX - sizeX / 2);
        const z = (this.rng() * 2 - 1) * (limitZ - sizeZ / 2);
        if (Math.abs(x) < halfSafe + sizeX && Math.abs(z) < halfSafe + sizeZ) continue;
        const candidate: Pillar = { x, z, halfX: sizeX / 2, halfZ: sizeZ / 2 };
        if (this.pillars.some((other) => this.overlaps(candidate, other))) continue;
        this.pillars.push(candidate);
        this.buildMesh(candidate);
        break;
      }
    }
  }

  private overlaps(a: Pillar, b: Pillar): boolean {
    const dx = Math.abs(a.x - b.x) - (a.halfX + b.halfX);
    const dz = Math.abs(a.z - b.z) - (a.halfZ + b.halfZ);
    return dx < MAP.pillarSeparation && dz < MAP.pillarSeparation && dx < 0 === dz < 0
      ? Math.max(dx, dz) < MAP.pillarSeparation
      : dx < MAP.pillarSeparation && dz < MAP.pillarSeparation;
  }

  private buildMesh(pillar: Pillar): void {
    const height = ARENA.wallHeight;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(pillar.halfX * 2, height, pillar.halfZ * 2),
      new THREE.MeshStandardMaterial({
        color: COLORS.pillar,
        emissive: COLORS.pillarEdge,
        emissiveIntensity: 0.35,
        roughness: 0.45,
        metalness: 0.35,
      }),
    );
    mesh.position.set(pillar.x, height / 2, pillar.z);
    this.group.add(mesh);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: COLORS.pillarEdge, transparent: true, opacity: 0.55 }),
    );
    edges.position.copy(mesh.position);
    this.group.add(edges);
  }

  /**
   * Saca un circulo de dentro de los pilares, con la resolucion mas corta.
   * Se llama despues de mover al actor: evita atravesar pilares.
   */
  resolve(position: THREE.Vector3, radius: number): void {
    for (const pillar of this.pillars) {
      const dx = position.x - pillar.x;
      const dz = position.z - pillar.z;
      const overlapX = pillar.halfX + radius - Math.abs(dx);
      const overlapZ = pillar.halfZ + radius - Math.abs(dz);
      if (overlapX <= 0 || overlapZ <= 0) continue;
      if (overlapX < overlapZ) position.x += Math.sign(dx || 1) * overlapX;
      else position.z += Math.sign(dz || 1) * overlapZ;
    }
  }

  clear(): void {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      }
    }
    this.pillars.length = 0;
  }
}
