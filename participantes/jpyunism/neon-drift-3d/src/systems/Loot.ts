import * as THREE from "three";
import { COLORS, LOOT } from "../core/Constants";
import type { OverdriveKind } from "../core/Constants";

/** Que hay adentro de una pieza de Botin. */
export type LootKind = "credits" | "repair" | "overdrive";

/** Una pieza ya recogida, para que Game aplique su efecto. */
export interface LootPickup {
  kind: LootKind;
  /** Creditos que trae (solo para `credits`). */
  amount: number;
  /** Que Capsula Overdrive era (solo para `overdrive`). */
  variant?: OverdriveKind;
}

/** Numeros de presentacion del Botin: tamano, giro y altura. */
const LOOT_LOOK = {
  creditsRadius: 0.16,
  repairRadius: 0.2,
  overdriveRadius: 0.26,
  flightHeight: 0.45,
  spinSpeed: 2.4,
  bobSpeed: 3,
  bobAmplitude: 0.08,
  blinkRate: 8,
} as const;

interface Piece {
  kind: LootKind;
  amount: number;
  mesh: THREE.Mesh;
  /** Segundos que le quedan antes de desvanecerse. */
  life: number;
  /** Altura base, para el vaiven. */
  floor: number;
  /** Que Capsula Overdrive es, si es una. */
  variant?: OverdriveKind;
  /** La trae el Pulso Iman: vuela sin importar la distancia. */
  pulled: boolean;
}

/**
 * Botin de Arena: objetos fisicos que caen donde muere un Hostil.
 *
 * Se atraen a corta distancia y se recogen al pisarlos, asi que ir a buscarlos es una
 * decision. No conoce la Racha ni la vida del Jugador: solo devuelve lo que se recogio y
 * Game decide cuanto vale.
 */
export class Loot {
  private readonly pieces: Piece[] = [];
  private readonly geometries: Record<LootKind, THREE.BufferGeometry>;
  private readonly materials: Record<LootKind, THREE.MeshBasicMaterial>;

  constructor(private readonly scene: THREE.Scene) {
    this.geometries = {
      credits: new THREE.OctahedronGeometry(LOOT_LOOK.creditsRadius, 0),
      repair: new THREE.BoxGeometry(LOOT_LOOK.repairRadius * 1.4, LOOT_LOOK.repairRadius * 1.4, LOOT_LOOK.repairRadius * 1.4),
      overdrive: new THREE.IcosahedronGeometry(LOOT_LOOK.overdriveRadius, 0),
    };
    this.materials = {
      credits: new THREE.MeshBasicMaterial({ color: COLORS.gold }),
      repair: new THREE.MeshBasicMaterial({ color: COLORS.repair }),
      overdrive: new THREE.MeshBasicMaterial({ color: COLORS.overdrive }),
    };
  }

  /**
   * Suelta una pieza en el piso. Los Creditos cercanos se fusionan en vez de apilarse:
   * una Horda deja decenas y sin fusion el piso se vuelve ilegible.
   */
  spawn(kind: LootKind, position: THREE.Vector3, amount = 0, variant?: OverdriveKind): void {
    if (kind === "credits" && this.mergeCredit(position, amount)) return;
    if (this.pieces.length >= LOOT.maxActive) {
      // El tope no puede borrar Monedas: se pliegan en el Credito mas cercano.
      if (!this.foldIntoNearestCredit(position, amount)) return;
      return;
    }
    const mesh = new THREE.Mesh(this.geometries[kind], this.materials[kind]);
    mesh.position.set(position.x, LOOT_LOOK.flightHeight, position.z);
    this.scene.add(mesh);
    this.pieces.push({
      kind,
      amount,
      mesh,
      life: LOOT.lifetime,
      floor: LOOT_LOOK.flightHeight,
      variant,
      pulled: false,
    });
  }

  /** Fusiona un Credito con uno que ya esta cerca. Devuelve true si lo hizo. */
  private mergeCredit(position: THREE.Vector3, amount: number): boolean {
    const near = this.nearestCredit(position, LOOT.mergeRadius);
    if (near === null) return false;
    near.amount += amount;
    // Renovar la vida del que queda: fusionar no puede adelantar la desaparicion.
    near.life = LOOT.lifetime;
    return true;
  }

  /** Pasa el valor al Credito mas cercano cuando no cabe una pieza nueva. */
  private foldIntoNearestCredit(position: THREE.Vector3, amount: number): boolean {
    const near = this.nearestCredit(position, Number.POSITIVE_INFINITY);
    if (near === null) return false;
    near.amount += amount;
    near.life = LOOT.lifetime;
    return true;
  }

  private nearestCredit(position: THREE.Vector3, radius: number): Piece | null {
    let best: Piece | null = null;
    let bestDistance = radius;
    for (const piece of this.pieces) {
      if (piece.kind !== "credits") continue;
      const distance = Math.hypot(
        piece.mesh.position.x - position.x,
        piece.mesh.position.z - position.z,
      );
      if (distance > bestDistance) continue;
      bestDistance = distance;
      best = piece;
    }
    return best;
  }

  /** Pulso Iman: todo el Botin del piso vuela al Jugador de una vez. */
  pullAll(): void {
    for (const piece of this.pieces) piece.pulled = true;
  }

  /**
   * Atrae, recoge y envejece. Devuelve lo recogido en este frame: el efecto lo aplica Game.
   * Una pieza fuera del iman se queda quieta; adentro, vuela hacia el Jugador y se junta.
   */
  update(
    dt: number,
    player: THREE.Vector3,
    age: number,
    magnetRadius: number = LOOT.magnetRadius,
  ): LootPickup[] {
    const picked: LootPickup[] = [];
    for (let index = this.pieces.length - 1; index >= 0; index -= 1) {
      const piece = this.pieces[index];
      piece.life -= dt;
      const dx = player.x - piece.mesh.position.x;
      const dz = player.z - piece.mesh.position.z;
      const distance = Math.hypot(dx, dz);

      if (distance <= LOOT.pickupRadius) {
        picked.push({ kind: piece.kind, amount: piece.amount, variant: piece.variant });
        this.remove(index);
        continue;
      }

      const reach = piece.pulled ? Number.POSITIVE_INFINITY : magnetRadius;
      const speed = piece.pulled ? LOOT.magnetPulseSpeed : LOOT.magnetSpeed;
      if (distance <= reach && distance > 1e-4) {
        const step = Math.min(distance, speed * dt);
        piece.mesh.position.x += (dx / distance) * step;
        piece.mesh.position.z += (dz / distance) * step;
      }

      piece.mesh.rotation.y += dt * LOOT_LOOK.spinSpeed;
      piece.mesh.position.y =
        piece.floor + Math.sin(age * LOOT_LOOK.bobSpeed + index) * LOOT_LOOK.bobAmplitude;

      if (piece.life <= 0) {
        this.remove(index);
        continue;
      }
      // Parpadeo de aviso: se apaga y se prende para que se note que se va.
      if (piece.life < LOOT.lifetime - LOOT.blinkAt) {
        piece.mesh.visible = Math.sin(age * LOOT_LOOK.blinkRate) > 0;
      }
    }
    return picked;
  }

  clear(): void {
    for (let index = this.pieces.length - 1; index >= 0; index -= 1) this.remove(index);
  }

  get count(): number {
    return this.pieces.length;
  }

  /** Cuantas piezas de un tipo hay en el piso: lo usa el gate. */
  countOf(kind: LootKind): number {
    return this.pieces.filter((piece) => piece.kind === kind).length;
  }

  private remove(index: number): void {
    const piece = this.pieces[index];
    this.scene.remove(piece.mesh);
    this.pieces.splice(index, 1);
  }
}
